# launchpad

Three Node.js services, one Astro frontend, one shared Argo CD, three stages.

```
.
├── services/                 Node.js APIs (no dependencies, node:http + node:test)
│   ├── catalog/              GET /products[?q,category,maxPrice]  /products/:id  /categories
│   ├── orders/               GET /orders[?userId,status]  /orders/:id  /statuses, POST /orders
│   └── users/                GET /users[?q]  /users/:id         (every service: GET / lists its routes)
├── web/                      Astro (SSR): joins the 3 services (orders with customer, items, total)
├── deploy/
│   ├── chart/                one Helm chart shared by every app (Deployment + Service)
│   ├── stages/               one values file per stage x app, the only thing CI edits
│   │   ├── staging/            catalog.yaml  orders.yaml  users.yaml  web.yaml
│   │   ├── staging2/
│   │   └── staging3/
│   ├── argocd/launchpad.yaml   AppProject + ApplicationSet (one Application per stage file)
│   └── local/git-server.yaml in-cluster git server: stands in for GitHub locally
├── .github/workflows/
│   ├── ci.yml                PR: test + build + push changed apps to GHCR; manual run: any branch -> any stage
│   └── promote.yml           manual: copy image tags between stages (e.g. staging -> staging2/3)
├── run.sh                    everything local (./run.sh for help)
└── scripts/promote.sh        used by promote.yml, runnable locally
```

## Flow

```
pull request ──> ci: detect changed apps ──> npm test + build + push ghcr.io/<owner>/launchpad-<app>:<sha>
                 deploys nothing; pushes to main run nothing
Actions > ci > Run workflow (branch X, staging|2|3) ──> build all apps of X, commit tags to that stage on main
                                                      ──> Argo CD syncs that namespace
Actions > promote (staging -> staging2|staging3, ...) ──> copy tags ──> Argo CD syncs the target
```

Images are tagged only with the commit SHA (no `latest`), so every stage file pins exactly what runs.
An empty `tag: ""` means the stage was never deployed; the chart refuses to render until it is.

**Stages**: any branch (main included) can go to any of `staging`, `staging2`, `staging3`.
**Deploy**: Actions → ci → Run workflow → pick the branch and the stage.
Only the images come from the branch; the chart and stage config stay on `main`.
A PR only builds the apps whose folder it changes (diff vs. its base branch).

Git is the source of truth. Deploying = a commit changing `image.tag`, so rollback = `git revert`.
Each stage only moves when its own files change, so stages never affect each other.

## Run it

Local, no GitHub needed. Same Argo CD flow, but GitHub is an in-cluster git server
and the images are built inside minikube (`launchpad-<app>:dev`):

```sh
./run.sh up          # minikube + Argo CD + git server, build, sync -> 12 apps in Argo CD
./run.sh open        # staging :4321, staging2 :4322, staging3 :4323
./run.sh build       # after code changes
./run.sh sync        # after changes in deploy/ (pushes a snapshot of this folder)
./run.sh             # all commands
```

Real GitOps:

1. Repo: `github.com/oltionzefi/argocd-poc-launchpad` (owner set in `deploy/argocd/launchpad.yaml`).
2. Open a PR → ci builds the changed images. Actions → ci → Run workflow deploys a branch to a stage.
3. Make the GHCR packages public (or add an imagePullSecret), then `kubectl apply -f deploy/argocd/launchpad.yaml`.
4. Promote via **Actions → promote**. Add required reviewers to the `staging2`/`staging3` environments to gate it.

## Extend

- **New service**: copy `services/catalog`, add it to the app list in the `changes` job of `ci.yml`, add `<name>.yaml` to each stage.
- **New stage**: new folder in `deploy/stages/`, a destination in the AppProject, an option in `ci.yml` and `promote.yml`.
- **Per-stage config**: put it in the stage file (`replicas`, `env`, ...); promotion only moves the tag.
