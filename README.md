# relay

Relay is a CLI that opens a markdown document from your coding agent in a local window and waits for your reply. Instead of comment threads or approval forms, you edit the document directly and Relay returns your changes to the agent as a unified diff.

![An agent asks a question in Relay. The person runs a command in the document, ticks an option, rewrites a line and sends it. The agent receives a unified diff.](docs/demo.gif)

- **Run shell blocks in place.** Press `⌃J` inside a command block to run it; the output is inserted below and returned with your diff.
- **Render rich content inline.** Tables, Mermaid diagrams, HTML, SVG and images are drawn inside the document.
- **Review code diffs.** Edit a diff block or add remarks directly in it; each remark is sent back with its file and line.
- **Queue multiple agents.** Several agents can ask at once, and their documents wait in line in one window.
- **Works with any agent.** Any agent that can run a shell command can use Relay, with no server to register.

## Is it for you?

Relay is built for developers who use Vim keys and prefer editing an agent's text directly over leaving comments. Vim keybindings are always on. Relay supports macOS and Linux, not Windows.

If you prefer comment threads, a browser UI or team sharing, look at [Plannotator](https://github.com/backnotprop/plannotator). It supports more agents out of the box and can also send direct edits as a diff.

## Install

Requires Node 22.12 or newer.

```sh
npm install -g @axkirillov/relay
```

The first window takes longer to open because Relay downloads Electron on first run. On Linux, running a command in a live terminal (`⌃⇧J`) requires `node-pty`, which npm compiles during install; if that build fails, everything else still works.

To build from source, see [Install from source](docs/manual.md#install-from-source).

## Try it

```sh
printf '# Lunch\n\n- [ ] Soup\n- [ ] Pizza\n' > lunch.md
relay lunch.md
```

| Key | Action |
|---|---|
| `⌃J` | Run the command or toggle the checkbox under the cursor |
| `]r` and `]x` | Jump to the next command or checkbox |
| `ZZ` or `⌘S` | Send your reply |
| `:q` | Close without replying |
| `:help` | List every shortcut |

## Connect your agent

The plugin instructs the agent to communicate with you through Relay. **It makes Relay the agent's only channel to you**, so enable it only where you want that behavior.

Claude Code:

```sh
claude plugin marketplace add axkirillov/relay
claude plugin install relay@relay
```

pi:

```sh
pi install git:github.com/axkirillov/relay
```

For any other agent, add this to its instructions:

> To ask me something, write a markdown file and run `relay <file.md>` in the background. When it exits, read its output: it is a diff of my answer. Run `relay --help` to see what the document can contain.

## Safety

Nothing runs when a document opens. Commands execute only when you trigger them, using your own permissions, so read them before running. Relay serves documents locally on your computer only and stores every exchange in `~/.relay/`.

## Learn more

- [The manual](docs/manual.md) covers every feature, key and setting.
- [SPEC.md](SPEC.md) explains the design and the reasons behind it.
- [`@axkirillov/relay-document`](packages/document/README.md) embeds a Relay document inside your own application.

MIT licence.
