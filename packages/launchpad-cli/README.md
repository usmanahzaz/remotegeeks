# @remotegeeks/launchpad

Deploy and manage your RemoteGeeks Launchpad apps from the terminal, or let your AI coding tool do it.

```bash
npx @remotegeeks/launchpad login          # paste a token from Launchpad → AI tools
npx @remotegeeks/launchpad link store-7k2 # this folder deploys to that app
npx @remotegeeks/launchpad deploy         # deploy the latest commit and follow the build
npx @remotegeeks/launchpad logs           # recent runtime logs (--build for the build log)
npx @remotegeeks/launchpad env set API_URL=https://api.example.com
```

The token is saved to `~/.config/launchpad/config.json` (readable only by you). `LAUNCHPAD_TOKEN`
overrides it, for CI. Variables can be set but never read back. Uses the Launchpad REST API v1.

Status: ready to publish; not yet on npm (needs RemoteGeeks' npm organisation). Until then, run it from
this repository: `node packages/launchpad-cli/bin/launchpad.mjs help`.
