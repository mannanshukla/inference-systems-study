import json
from pathlib import Path
import unittest

from worker import chat

request = json.loads(Path(__file__).with_name("request.json").read_text())


class ChatTests(unittest.TestCase):
    def test_valid(self):
        status, reply = chat(request, "v1")
        self.assertEqual(status, 200)
        self.assertEqual(reply["revision"], "v1")
        self.assertEqual(reply["choices"][0]["message"]["content"], "hello from v1")

    def test_wrong_model(self):
        self.assertEqual(chat(dict(request, model="unknown"), "v1")[0], 400)

    def test_unready(self):
        self.assertEqual(chat(request, "broken")[0], 503)

    def test_empty_messages(self):
        status, reply = chat(dict(request, messages=[]), "v1")
        self.assertEqual(status, 400)
        self.assertIn("error", reply)
