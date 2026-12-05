# launchpad

Three Node.js services, one Astro frontend, one shared Argo CD, three stages.

```
.
├── services/                 Node.js APIs (no dependencies, node:http + node:test)
│   ├── catalog/              GET /products
│   ├── orders/               GET /orders
│   └── users/                GET /users
├── web/                      Astro (SSR, node adapter): renders data from all 3 services
├── deploy/
│   ├── chart/                one Helm chart shared by every app (Deployment + Service)
│   ├── stages/               one values file per stage x app, the only thing CI edits
│   │   ├── staging/            catalog.yaml  orders.yaml  users.yaml  web.yaml
│   │   ├── staging2/
│   │   └── staging3/
│   ├── argocd/launchpad.yaml   AppProject + ApplicationSet (one Application per stage file)
│   └── local/git-server.yaml in-cluster git server: stands in for GitHub locally
├── .github/workflows/
│   ├── ci.yml                every branch: test + build + push to GHCR; main -> staging; branch -> staging2/3 (manual)
│   └── promote.yml           manual: copy image tags staging -> staging2 -> staging3
├── run.sh                    everything local (./run.sh for help)
└── scripts/promote.sh        used by promote.yml, runnable locally
```

## Flow

```
any branch push ──> ci: npm test + build + push ghcr.io/<owner>/launchpad-<app>:<sha>
main push ──> ci ──> commit tag to deploy/stages/staging/*  ──> Argo CD syncs ns staging
Actions > promote (staging -> staging2) ──> commit tags ──> Argo CD syncs ns staging2
Actions > promote (staging2 -> staging3) ──> ...
Actions > ci > Run workflow (branch X, staging2|3) ──> build X, commit tags to that stage on main
```

Images are tagged only with the commit SHA (no `latest`), so every stage file pins exactly what runs.
An empty `tag: ""` means the stage was never deployed; the chart refuses to render until it is.

**Stages**: `staging` = main, always. `staging2`/`staging3` = branches (or main via promote).
**Branch deployment**: Actions → ci → Run workflow → pick your branch and `staging2`/`staging3`.
Only the images come from the branch; the chart and stage config stay on `main`.
Running it from `main` deploys nothing: main reaches staging2/3 only via promote.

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
2. Merge to `main` → ci builds images and deploys `staging`.
3. Make the GHCR packages public (or add an imagePullSecret), then `kubectl apply -f deploy/argocd/launchpad.yaml`.
4. Promote via **Actions → promote**. Add required reviewers to the `staging2`/`staging3` environments to gate it.

## Extend

- **New service**: copy `services/catalog`, add it to the matrix in `ci.yml`, add `<name>.yaml` to each stage.
- **New stage**: new folder in `deploy/stages/`, a destination in the AppProject, an option in `promote.yml`.
- **Per-stage config**: put it in the stage file (`replicas`, `env`, ...); promotion only moves the tag.
