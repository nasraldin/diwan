# SonarQube setup (owner)

Official scan via [`SonarSource/sonarqube-scan-action`](https://github.com/SonarSource/sonarqube-scan-action) v8.4.1 in [`.github/workflows/sonarqube.yml`](../../.github/workflows/sonarqube.yml). Scope lives in [`sonar-project.properties`](../../sonar-project.properties).

Works with **SonarQube Server** or **SonarQube Cloud**. Diwan does not embed a Sonar instance.

`sonar.projectKey` (GitHub variable `SONAR_PROJECT_KEY`) is the stable technical id. `sonar.projectName` in the properties file is only the UI label (currently `Diwan`); it may differ from the key (for example key `SWF`, name `Diwan`).

## 1. Token and project

### SonarQube Server (typical for self-hosted)

1. Generate a **Global analysis** token if the project does not exist yet (first CI scan can provision it when your account may create projects). After the project exists, prefer a **Project analysis** token for that key and revoke the global one.
2. Choose the project key you want (for example `SWF`) and use it as `SONAR_PROJECT_KEY`.
3. Set `SONAR_HOST_URL` to the server base URL (for example `https://sonar.example.com`). The Cloud organization argument is commented out in the workflow for now.

### SonarQube Cloud

1. [Create / import the project](https://sonarcloud.io/projects/create) in the Cloud UI (Cloud does not rely on Server-style auto-provision from CI).
2. Generate a [personal access token](https://docs.sonarsource.com/sonarqube-cloud/managing-your-account/managing-tokens/) (or a Team scoped organization token).
3. Copy the **project key** and **organization key**.

## 2. GitHub Actions secrets and variables

Repository → **Settings** → **Secrets and variables** → **Actions**:

| Kind | Name | Value |
|---|---|---|
| Secret | `SONAR_TOKEN` | Analysis token ([Server](https://docs.sonarsource.com/sonarqube-server/latest/user-guide/managing-tokens/); [Cloud](https://docs.sonarsource.com/sonarqube-cloud/managing-your-account/managing-tokens/)) |
| Variable | `SONAR_PROJECT_KEY` | Project key (required — the workflow skips until this is set) |
| Variable | `SONAR_ORGANIZATION` | Commented out in the workflow for now. Restore the `sonar.organization` argument when using Cloud. |
| Variable | `SONAR_HOST_URL` | Server base URL only; leave unset for Cloud |

## 3. Confirm

1. Push to `main` or open a pull request.
2. The `sonarqube` job on the self-hosted Linux runners installs Node **24** (Sonar-supported LTS for the JS/TS analyzer; not the repo `.nvmrc` if that is newer), ensures `gpg`/`dirmngr`, runs the scanner, and uploads the analysis.
3. Open the project in Server or Cloud and confirm the latest analysis.

Self-hosted runners need `unzip`, `curl`, `gpg`, and `dirmngr` ([action prerequisites](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/ci-based-analysis/github-actions-for-sonarcloud)). The workflow installs `gnupg` and `dirmngr` via `apt-get` when they are missing (passwordless `sudo`). Prefer baking them into the runner image.

## 4. What this does not replace

CodeQL (DIW-747), Diwan Semgrep rules, gitleaks, and osv-scanner stay the repository’s CI security gates. SonarQube is an additional quality and security dashboard; do not drop those controls when Sonar is green.
