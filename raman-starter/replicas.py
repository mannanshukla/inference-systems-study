"""A one-writer register, with no consensus protocol."""
import argparse

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--write", required=True)
parser.add_argument("--read", required=True)
args = parser.parse_args()
written, readers = set(args.write), set(args.read)
if not written or not readers or (written | readers) - set("ABC"):
    parser.error("Use a nonempty subset of ABC for each set.")
via = "".join(sorted(written & readers))
print("Write acknowledged." if len(written) >= 2 else "Write lacked a majority.")
print("Reader sees version 1 via " + via + "." if via else "Reader sees version 0.")
