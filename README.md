# relay

**Your coding agent sends you a document. You edit it. The agent gets the diff.**

![An agent asks a question in Relay. The person runs a command in the document, ticks an option, rewrites a line and sends it. The agent receives a unified diff.](docs/demo.gif)

Relay is a command that opens a markdown document in a window and waits until you answer. There are no comment threads and no approval forms. You change the text itself, anywhere, and the agent reads your changes as a unified diff.

- **Run commands in your reply.** Press `⌃J` in a shell block. The output appears below it and goes back to the agent with your edits.
- **See more than text.** Tables, Mermaid diagrams, HTML, SVG and images are drawn in place.
- **Review code.** Edit a diff block or write a remark in it. Each remark goes back with its file and line.
- **Answer one agent at a time.** Several agents can ask at once. Their documents wait in line in one window.
- **Connect any agent.** An agent that can run a command can use Relay. There is no server to register.

## Is it for you?

Relay suits you if you like Vim and would rather change an agent's text than comment on it. The editor always uses Vim keys. Relay runs on macOS and Linux, not on Windows.

If you prefer comments, a browser or team sharing, try [Plannotator](https://github.com/backnotprop/plannotator). It works with more agents out of the box and can also send your direct edits as a diff.

## Install

You need Node 22.12 or newer.

```sh
npm install -g @axkirillov/relay
```

The first window takes longer to open because it downloads Electron. On Linux, running a command in a live terminal (`⌃⇧J`) also needs `node-pty`, which npm compiles during installation. If that fails, everything else still works.

To build it yourself, see [Install from source](docs/manual.md#install-from-source).

## Try it

```sh
printf '# Lunch\n\n- [ ] Soup\n- [ ] Pizza\n' > lunch.md
relay lunch.md
```

| Key | What it does |
|---|---|
| `⌃J` | Runs the command, or ticks the box, under the cursor |
| `]r` and `]x` | Go to the next command or the next box |
| `ZZ` or `⌘S` | Sends your reply |
| `:q` | Closes without replying |
| `:help` | Lists every shortcut |

## Connect your agent

The plugin teaches the agent to write to you through Relay. **It makes Relay the agent's only channel to you**, so load it only where you want that.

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

## Before you run a command

Nothing runs when a document opens. A command runs only when you start it, with your own permissions, so read it first. Relay serves the document on your computer only and keeps every exchange in `~/.relay/`.

## Learn more

- [The manual](docs/manual.md) covers every feature, key and setting.
- [SPEC.md](SPEC.md) explains the design and the reasons behind it.
- [`@axkirillov/relay-document`](packages/document/README.md) puts a Relay document inside your own application.

MIT licence.
