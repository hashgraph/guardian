---
tags:
  - flagged-for-rewrite
---

# Summary of URLs and Ports

### Using Docker:

<table><thead><tr><th width="199.33333333333326">Folder</th><th>URL</th><th>Target Deployment</th></tr></thead><tbody><tr><td>WEB_INTERFACE</td><td><a href="http://localhost:3000">http://localhost:3000</a></td><td>Production</td></tr><tr><td>API_GATEWAY</td><td><a href="http://localhost:3000/api/v1/">http://localhost:3000/api/v1/</a></td><td>Production</td></tr><tr><td>MRV_SENDER</td><td><a href="http://localhost:3000/mrv-sender/">http://localhost:3000/mrv-sender/</a></td><td>Demo</td></tr><tr><td>TOPIC_VIEWER</td><td><a href="http://localhost:3000/topic-viewer/">http://localhost:3000/topic-viewer/</a></td><td>Demo</td></tr><tr><td>API_DOCS</td><td><a href="http://localhost:3000/api-docs/v1/">http://localhost:3000/api-docs/v1/</a></td><td>Demo</td></tr><tr><td>MONGO-ADMIN-PANEL</td><td><a href="http://localhost:3000/mongo-admin">http://localhost:3000/mongo-admin</a></td><td>Demo</td></tr></tbody></table>

{% hint style="info" %}
**Which URLs answer depends on the Docker Compose file you start:**

* `docker-compose.yml` and `docker-compose-build.yml` (demo mode): every entry above except MONGO-ADMIN-PANEL. The `mongo-express` container runs, but the web proxy has no `/mongo-admin` route and the container's port is not published.
* `docker-compose-quickstart.yml` and `docker-compose-quickstart-build.yml`: WEB\_INTERFACE, API\_GATEWAY and API\_DOCS. These files do not start the MRV sender and the topic viewer, so `/mrv-sender/` and `/topic-viewer/` do not answer.
* `docker-compose-production.yml` and `docker-compose-production-build.yml`: WEB\_INTERFACE and API\_GATEWAY only.
* With the `docker-compose.ssl.yml` override, the web proxy listens on `https://localhost` (port 443) instead of port 3000, with the same routes as demo mode; `/mrv-sender/` and `/topic-viewer/` answer only if the base file starts those services.
* `/mongo-admin` is served only by the Indexer's web proxy, on the Indexer database: [http://localhost:3005/mongo-admin](http://localhost:3005/mongo-admin) with `docker-compose-indexer.yml` or `docker-compose-indexer-build.yml`.
{% endhint %}

#### Not in Docker:

<table><thead><tr><th width="230.33333333333331">Folder</th><th>URL</th><th>Target Deployment</th></tr></thead><tbody><tr><td>WEB_INTERFACE</td><td><a href="http://localhost:4200/">http://localhost:4200/</a></td><td>Production</td></tr><tr><td>API_GATEWAY</td><td><a href="http://localhost:3002/">http://localhost:3002/</a></td><td>Production</td></tr><tr><td>MRV_SENDER</td><td><a href="http://localhost:3005/">http://localhost:3005/</a></td><td>Demo</td></tr><tr><td>TOPIC_VIEWER</td><td><a href="http://localhost:3006/">http://localhost:3006/</a></td><td>Demo</td></tr><tr><td>API_DOCS</td><td><a href="http://localhost:3002/api-docs">http://localhost:3002/api-docs</a></td><td>Demo</td></tr></tbody></table>
