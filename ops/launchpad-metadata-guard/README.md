# Launchpad metadata guard

The storage and backup agents prove they run on our app server with a Google identity token from the Compute Engine
metadata service. Any process that can reach that service can get the same token, including customer apps running in
Docker, unless it is blocked. This guard drops all traffic from containers to `169.254.169.254`, so only the host
(where the agents run) can reach it. **Install it on every app server before relying on identity tokens.**

    sudo ./install.sh

It runs again on every boot (after Docker). To confirm, from inside any customer container:

    curl -s -m 3 -H 'Metadata-Flavor: Google' http://169.254.169.254/   # must time out

If you can't install it on a server, use a shared secret instead: set `LAUNCHPAD_STORAGE_AGENT_SECRET` (32+ characters)
in the site's settings and `LP_SECRET_<NAME>` in each agent's env file, then set `LAUNCHPAD_AGENT_REQUIRE_SECRET=true`
so identity tokens are refused.
