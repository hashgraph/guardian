---
tags:
  - concept
---

# IPFS Reading

Guardian stores documents and files on IPFS and reads them back when a user opens a document or a file. This page explains how Guardian reads from IPFS. It is for administrators who set up a Guardian instance or an Indexer.

#### The problem it solves

By default Guardian uses its own IPFS node for both uploads and reads. Docker Compose starts this node as the `ipfs-node` service, so a default installation needs no external IPFS service.

Uploads and reads are separate jobs. A file is stored under its content hash (CID), so any IPFS source can return it. The administrator can change either job: read through Helia, which finds the file in the IPFS network by itself, or upload to Filebase instead of the own node.

#### How it works

The `IPFS_READER` setting chooses the reader. It has two values:

* `kubo` is the default. Guardian reads every file from the IPFS node address you set: `IPFS_PUBLIC_GATEWAY` in Guardian, `IPFS_GATEWAY` in the Indexer. This is normally your own node, for example `http://ipfs-node:8080/ipfs/{cid}`.
* `helia` makes Guardian read through Helia. Helia looks up which peers hold the file, downloads it, and checks every block against its hash. A file that does not match its hash is refused. You do not need your own IPFS node for reading.

Default setup: `IPFS_PROVIDER="local"` and `IPFS_READER="kubo"`. Guardian uploads a file to `ipfs-node` and reads it back from the same node at `http://ipfs-node:8080/ipfs/{cid}`.

Optional setups:

* **Helia for reads.** Set `IPFS_READER="helia"`. Guardian finds files in the IPFS network and checks every block, without a gateway address. Example: an instance uploads to Filebase and runs no IPFS node of its own.
* **Filebase for uploads.** Set `IPFS_PROVIDER="filebase"` and a Filebase bucket token in `IPFS_STORAGE_API_KEY`. Reading uses `IPFS_PUBLIC_GATEWAY`, so the reader must be able to find Filebase content: use Helia, or keep your own node connected to the IPFS network.

Both readers use the same time limits. When a file cannot be read, the user sees the same "file not found" result with either reader.

#### Key distinctions

* The reader only reads. Uploads go through `IPFS_PROVIDER`: `local` (the default, your own node) or `filebase`.
* Guardian's worker service and both Indexer services, `indexer-service` and `indexer-worker-service`, support the Helia reader. Each one uses its own settings.
* The Indexer still checks whether a file is available through `IPFS_CHECK_GATEWAY`. Helia replaces only the file reading.
* topic-viewer always reads from your own IPFS node.
* Some older schemas require file values in the form `https://ipfs.io/ipfs/<cid>`, so Guardian keeps storing them that way. Guardian takes only the CID from such a value and never contacts ipfs.io.

#### Related

* Task: [Enable the Helia reader](enable-helia-reader.md)
