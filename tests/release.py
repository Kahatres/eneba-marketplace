"""Exercise the real release script with isolated command doubles. No Docker or network."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "ops" / "release.sh"
A, B = "a" * 40, "b" * 40


class Release(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        shutil.copy(SCRIPT, self.root / "release.sh")
        (self.root / ".env").write_text("DOMAIN=example.org\n")
        for name, body in {
            "docker": """
case "$1 $2" in
 "image load") cat >/dev/null ;;
 "image inspect") echo "${5#*:}" ;;
 "compose --env-file") echo "$REVISION" > running; test "$REVISION" != "$BROKEN" ;;
 *) exit 2 ;;
esac""",
            "curl": """v=$(cat running)
if [ "$v" = "$STALE" ]; then v=other; fi
printf '{"status":"ok","revision":"%s"}' "$v" """,
            "sleep": "exit 0",
        }.items():
            f = self.root / name
            f.write_text("#!/bin/sh\n" + body + "\n")
            f.chmod(0o700)

    def invoke(self, command, **env):
        return subprocess.run(["bash", "release.sh"], cwd=self.root, input=b"",
            env={"PATH": str(self.root) + ":" + os.environ["PATH"],
                 "SSH_ORIGINAL_COMMAND": command, **env},capture_output=True)

    def test_promote_and_revert(self):
        for rev in [A, B, B]:
            self.assertEqual(self.invoke("deploy "+rev).returncode, 0)
        self.assertEqual(self.invoke("rollback").returncode, 0)
        self.assertEqual((self.root/"active").read_text().strip(), A)

    def test_failed_upgrade(self):
        self.assertEqual(self.invoke("deploy "+A).returncode, 0)
        for failure in ("BROKEN", "STALE"):
            self.assertNotEqual(self.invoke("deploy "+B, **{failure:B}).returncode, 0)
            for path in ["active","running"]:
                self.assertEqual((self.root/path).read_text().strip(), A)

    def test_invalid_or_failed_first_release(self):
        self.assertNotEqual(self.invoke("deploy latest").returncode, 0)
        self.assertNotEqual(self.invoke("deploy "+B, BROKEN=B).returncode, 0)
        self.assertFalse((self.root/"active").exists())


if __name__ == "__main__":
    unittest.main()
