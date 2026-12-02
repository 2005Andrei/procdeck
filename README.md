# procdeck

lightweight localhost dashboard and CLI for everything running on local machine:
dev servers (vite, bun, next, uvicorn…), docker containers, browser tabs, and every other process, with memory and CPU for each.

i like it, and am using it on multiple machines. if you're interested in installing, read below:


## install

requires linux and [bun](https://bun.sh). the installer build the ui  automatically when dist is missing


```sh
just install          # cli in ~/.local/bin + systemd --user service on http://localhost:7878
just install-cli      # cli only, no background service
just uninstall
PROCDECK_PORT=9000 just install
```


without `just`, run `./install.sh [--no-service|--uninstall]`.

## use

```sh
procdeck                     # overview: servers, docker, browsers, top apps
procdeck ports [--all]       # listening servers (+ root/system ports with --all)
procdeck docker [--all]      # containers (+ stopped with --all)
procdeck docker restart api  # stop | start | restart | pause | unpause
procdeck tabs                # browser processes and open tabs
procdeck top -n 20 [--cpu]
procdeck watch               # live terminal view
procdeck kill :5173          # kill whatever listens on a port (or a pid; -9 for sigkill)
procdeck open                # open the dashboard (starts it if needed)
procdeck start|stop|restart|logs
procdeck serve --port 7878   # run the server in the foreground
```

any inspect command accepts `--json`.

### development

```sh
just dev  
just build
just serve
just check
```



### per-tab memory for helium (it's what i personally use)

without any setup, procdeck reads tab titles and urls from helium's session file. 
chromium does not expose which renderer process belongs to which tab, so live per-tab memory requires the DevTools port:

```sh
procdeck tabs enable     # or just helium-tabs
# restart Helium
```

this adds `--remote-debugging-port=9222` to `~/.config/helium-browser-flags.conf`. procdeck can then show each tab's js heap and focus or close tabs from the dashboard
**tradeoff:** it's insecure - any program on the machine can control the browser through `127.0.0.1:9222`. you can undo it with `procdeck tabs disable`

## security

- the server binds to `127.0.0.1` only.
- requests whose `Host` is not localhost are rejected (protects against DNS rebinding).

## not implemented (yet)

- **exact per-tab memory (rss/pss per tab).**
- **firefox/Zen/LibreWolf tab lists.**
- **tab actions without the DevTools port.**
- **session-file tabs from other profiles**
- **udp listeners and Unix-socket servers**
- **ports owned by root or other users:**
- **podman/rootless Docker:**
- **history**
- **process tree view**
- **renice, suspend/resume (sigstop/sigcont) and other signals**
- **container logs/exec**
- **remote/lan access with authentication.**
- **single-binary build**
