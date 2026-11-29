#!/usr/bin/env bash
# Sets up a local Minecraft Java dev server for Skybot in ./server
#
# Usage (from the repo folder):
#   scripts/setup-server.sh                          # empty void world
#   scripts/setup-server.sh --world ~/Downloads/skyblock.zip   # load a Skyblock map
#
# Options:
#   --world PATH     A world as a .zip file or a folder. The script finds the
#                    folder with level.dat inside it and copies it into ./server.
#   --version VER    Minecraft version (default 26.1, the newest Mineflayer supports)
#   --memory SIZE    Server memory (default 2G)
#   --difficulty D   peaceful (default), easy, normal or hard. Also updates an
#                    existing server.properties. Restart the server after.
#
# It downloads the official server jar from Mojang, checks your Java version,
# and writes settings for offline mode, so the bot can join without its own
# Minecraft account. The server only listens on this computer (127.0.0.1),
# because offline mode lets anyone join under any name.
#
# Needs: curl, python3, java.

set -euo pipefail

VERSION="26.1"
MEMORY="2G"
WORLD=""
DIFFICULTY=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --world) WORLD="$2"; shift 2 ;;
    --version) VERSION="$2"; shift 2 ;;
    --memory) MEMORY="$2"; shift 2 ;;
    --difficulty) DIFFICULTY="$2"; shift 2 ;;
    -h|--help) sed -n '2,22p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1 (try --help)" >&2; exit 1 ;;
  esac
done

if [[ -n "$DIFFICULTY" && ! "$DIFFICULTY" =~ ^(peaceful|easy|normal|hard)$ ]]; then
  echo "Difficulty must be peaceful, easy, normal or hard, not: $DIFFICULTY" >&2
  exit 1
fi

if [[ ! "$VERSION" =~ ^[0-9A-Za-z.-]+$ ]]; then
  echo "That doesn't look like a Minecraft version: $VERSION" >&2
  exit 1
fi

for tool in curl python3 java; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    case "$tool" in
      java) echo "Java was not found. On openSUSE, find a recent one with: zypper search openjdk" >&2 ;;
      *) echo "$tool was not found. On openSUSE: sudo zypper install $tool" >&2 ;;
    esac
    exit 1
  fi
done

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SERVER_DIR="$REPO_DIR/server"
mkdir -p "$SERVER_DIR"

json_get() { python3 -I -c "import json,sys; d=json.load(sys.stdin); print(eval(sys.argv[1], {'d': d}))" "$1"; }

echo "Looking up Minecraft $VERSION..."
MANIFEST="$(curl -fsSL https://piston-meta.mojang.com/mc/game/version_manifest_v2.json)"
VERSION_URL="$(printf '%s' "$MANIFEST" | json_get "next((v['url'] for v in d['versions'] if v['id'] == '$VERSION'), '')")"
if [[ -z "$VERSION_URL" ]]; then
  echo "Minecraft version $VERSION was not found in Mojang's version list." >&2
  exit 1
fi
DETAILS="$(curl -fsSL "$VERSION_URL")"
REQUIRED_JAVA="$(printf '%s' "$DETAILS" | json_get "d['javaVersion']['majorVersion']")"
JAR_URL="$(printf '%s' "$DETAILS" | json_get "d['downloads']['server']['url']")"
JAR_SHA1="$(printf '%s' "$DETAILS" | json_get "d['downloads']['server']['sha1']")"

# Check Java.
JAVA_MAJOR="$(java -version 2>&1 | grep -m1 'version "' | sed -E 's/.*version "([0-9]+).*/\1/')"
if [[ "$JAVA_MAJOR" =~ ^[0-9]+$ ]] && (( JAVA_MAJOR < REQUIRED_JAVA )); then
  echo "Minecraft $VERSION needs Java $REQUIRED_JAVA or newer, but you have Java $JAVA_MAJOR." >&2
  echo "On openSUSE: sudo zypper install java-$REQUIRED_JAVA-openjdk" >&2
  exit 1
fi
echo "Java $JAVA_MAJOR found (needs $REQUIRED_JAVA+)."

# Download the server jar and verify it.
JAR="$SERVER_DIR/server.jar"
if [[ -f "$JAR" ]] && [[ "$(sha1sum "$JAR" | cut -d' ' -f1)" == "$JAR_SHA1" ]]; then
  echo "server.jar for $VERSION is already downloaded."
else
  echo "Downloading server.jar..."
  curl -fsSL "$JAR_URL" -o "$JAR"
  if [[ "$(sha1sum "$JAR" | cut -d' ' -f1)" != "$JAR_SHA1" ]]; then
    echo "Download check failed (SHA-1 mismatch). Run the script again." >&2
    exit 1
  fi
fi

# EULA.
if ! grep -qs '^eula=true' "$SERVER_DIR/eula.txt"; then
  read -r -p "Do you accept the Minecraft EULA (https://aka.ms/MinecraftEULA)? [y/N] " answer
  if [[ ! "$answer" =~ ^[Yy] ]]; then
    echo "You need to accept the EULA to run a Minecraft server." >&2
    exit 1
  fi
  echo "eula=true" > "$SERVER_DIR/eula.txt"
fi

# Optional: copy in a world (a .zip or a folder that contains level.dat somewhere inside).
LEVEL_NAME="skyblock"
if [[ -n "$WORLD" ]]; then
  if [[ -e "$SERVER_DIR/$LEVEL_NAME" ]]; then
    echo "server/$LEVEL_NAME already exists. Move or delete it first if you want a fresh copy of the map." >&2
    exit 1
  fi
  python3 -I - "$WORLD" "$SERVER_DIR/$LEVEL_NAME" <<'PY'
import os, shutil, sys, tempfile, zipfile
src, dest = sys.argv[1], sys.argv[2]
src = os.path.expanduser(src)
with tempfile.TemporaryDirectory() as tmp:
    if os.path.isfile(src) and zipfile.is_zipfile(src):
        with zipfile.ZipFile(src) as z:
            for name in z.namelist():
                target = os.path.realpath(os.path.join(tmp, name))
                if not target.startswith(os.path.realpath(tmp) + os.sep):
                    sys.exit(f"Refusing to unpack {name}: it points outside the folder.")
            z.extractall(tmp)
        root = tmp
    elif os.path.isdir(src):
        root = src
    else:
        sys.exit(f"{src} is not a .zip file or a folder.")
    found = [d for d, _, files in os.walk(root) if 'level.dat' in files]
    if not found:
        sys.exit("No level.dat found in that world, so it doesn't look like a Minecraft world.")
    world = min(found, key=len)
    shutil.copytree(world, dest)
    print(f"Copied the world from {os.path.relpath(world, root) if root == tmp else world} into server/{os.path.basename(dest)}.")
PY
  echo "Back up server/$LEVEL_NAME if you want to keep an untouched copy: the server upgrades old maps when it loads them."
fi

# Server settings. New chunks are empty void, so a Skyblock map stays an island.
PROPS="$SERVER_DIR/server.properties"
if [[ -f "$PROPS" ]]; then
  echo "server.properties already exists, leaving it as it is."
else
  cat > "$PROPS" <<'EOF'
online-mode=false
server-ip=127.0.0.1
server-port=25565
level-name=skyblock
level-type=minecraft\:flat
generator-settings={"layers"\:[{"block"\:"minecraft\:air","height"\:1}],"biome"\:"minecraft\:plains","structure_overrides"\:[]}
generate-structures=false
difficulty=peaceful
spawn-protection=0
gamemode=survival
motd=Skybot dev server
EOF
fi
if [[ -n "$DIFFICULTY" ]]; then
  sed -i "s/^difficulty=.*/difficulty=$DIFFICULTY/" "$PROPS"
  echo "Difficulty set to $DIFFICULTY."
fi

# Start script.
cat > "$SERVER_DIR/start.sh" <<EOF
#!/usr/bin/env bash
cd "\$(dirname "\$0")"
exec java -Xmx$MEMORY -jar server.jar nogui
EOF
chmod +x "$SERVER_DIR/start.sh"

echo
echo "Done. Start the server with:  server/start.sh"
