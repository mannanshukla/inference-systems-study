"""Publish the tracked site directory to the existing Systems Lab project."""

import json
import os
import subprocess
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

MCP_URL = "https://app.getspawnpoint.com/mcp"
PROJECT_ID = "proj_a0da45bfce57e488"
PROJECT_NAME = "Inference Systems Study Lab"
SITE_URL = "https://inference-systems-study.spwt.app"


def read_reply(response, request_id):
    """A Streamable HTTP response may have progress events before the result."""
    if response.headers.get_content_type() == "application/json":
        return json.load(response)
    if response.headers.get_content_type() != "text/event-stream":
        raise RuntimeError("Unexpected response format from Spawnpoint")
    data = []
    for line in response:
        if line.startswith(b"data:"):
            data.append(line[5:].strip())
        if not line.strip() and data:
            payload = b"\n".join(data)
            data.clear()
            if payload:
                event = json.loads(payload)
                if event.get("id") == request_id:
                    return event
    raise RuntimeError("Spawnpoint closed the stream before sending a result")


class Spawnpoint:
    def __init__(self, token):
        self.token = token
        self.headers = {
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        }
        self.sequence = 0
        result = self.request("initialize", {
            "protocolVersion": "2025-11-25",
            "capabilities": {},
            "clientInfo": {"name": "systems-lab-deploy", "version": "1.0"},
        })
        self.headers["MCP-Protocol-Version"] = result["protocolVersion"]
        self.request("notifications/initialized", {})

    def request(self, method, params):
        self.sequence += 1
        message = {"jsonrpc": "2.0", "method": method, "params": params}
        if method != "notifications/initialized":
            message["id"] = self.sequence
        req = Request(MCP_URL, data=json.dumps(message).encode(), headers=self.headers)
        req.add_unredirected_header("Authorization", f"Bearer {self.token}")
        with urlopen(req, timeout=75) as response:
            if session := response.headers.get("Mcp-Session-Id"):
                self.headers["Mcp-Session-Id"] = session
            if "id" not in message:
                return
            reply = read_reply(response, self.sequence)
        if "error" in reply or reply.get("id") != self.sequence:
            raise RuntimeError(f"Spawnpoint rejected {params.get('name', method)}")
        return reply["result"]

    def call(self, tool, **arguments):
        result = self.request("tools/call", {"name": tool, "arguments": arguments})
        if result.get("isError"):
            raise RuntimeError(f"{tool} failed. Check the project and token in Spawnpoint.")
        if result.get("structuredContent"):
            return result["structuredContent"]
        return json.loads(result["content"][0]["text"])


def check_target(project):
    url = project.get("share_url") or project.get("url", "")
    if project["project_id"] != PROJECT_ID or url.rstrip("/") != SITE_URL:
        raise RuntimeError("Spawnpoint returned a different project or address")


def verify_homepage():
    expected = Path("site/index.html").read_bytes()
    for delay in (0, 2, 4, 8, 16):
        time.sleep(delay)
        try:
            req = Request(SITE_URL + "/", headers={"Cache-Control": "no-cache"})
            with urlopen(req, timeout=15) as response:
                if response.url == SITE_URL + "/" and response.read() == expected:
                    return
        except URLError:
            continue
    raise RuntimeError("The deployed homepage did not match site/index.html")


def deploy():
    token = os.environ.pop("SPAWNPOINT_TOKEN", "").strip()
    if not token:
        raise RuntimeError("Set SPAWNPOINT_TOKEN in the production environment on GitHub")
    client = Spawnpoint(token)
    project = client.call("get_project", project_id=PROJECT_ID)
    check_target(project)
    if project["name"] != PROJECT_NAME:
        raise RuntimeError("Project name changed. Refusing to create a second project.")

    # Archive the committed site only, excluding the backup, docs and workflow.
    bundle = subprocess.check_output(["git", "archive", "--format=tar.gz", "HEAD:site"])
    upload = client.call("create_upload")
    if urlsplit(upload["upload_url"]).scheme != "https":
        raise RuntimeError("Spawnpoint did not provide a secure upload URL")
    request = Request(upload["upload_url"], data=bundle, method="PUT",
                      headers={"Content-Type": "application/gzip"})
    with urlopen(request, timeout=90) as response:
        response.read()

    result = client.call("deploy_project", name=PROJECT_NAME, runtime="static",
                         upload_id=upload["upload_id"])
    if result["project_id"] != PROJECT_ID:
        raise RuntimeError("Unexpected deployment project ID")
    for _ in range(5):
        status = client.call("watch_deploy", project_id=PROJECT_ID, wait_seconds=30)
        if status["status"] != "spawning":
            break
    if status["status"] != "running":
        raise RuntimeError("Deployment did not reach running status. Check the Spawnpoint deploy log.")
    check_target(status)
    verify_homepage()
    print(f"Deployed and verified {SITE_URL}/")


if __name__ == "__main__":
    try:
        deploy()
    except HTTPError as error:
        raise SystemExit(f"Deployment request failed (HTTP {error.code}). Check the production token and project.") from None
    except URLError:
        raise SystemExit("Could not connect to Spawnpoint.") from None
