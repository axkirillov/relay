# relay

A CLI that hands a markdown document to a human and blocks until they answer. They edit the document, and the agent gets a unified diff of their edits.

```sh
npm install -g @axkirillov/relay
relay question.md
```

macOS and Linux. The editor uses Vim keys. The first window takes longer to open because it downloads Electron.

See the [demo and introduction](https://github.com/axkirillov/relay#readme) and the [manual](https://github.com/axkirillov/relay/blob/main/docs/manual.md).
