# SonarQube setup (owner)

Official scan via [`SonarSource/sonarqube-scan-action`](https://github.com/SonarSource/sonarqube-scan-action) v8.4.1 in [`.github/workflows/sonarqube.yml`](../../.github/workflows/sonarqube.yml). Scope lives in [`sonar-project.properties`](../../sonar-project.properties).

Works with **SonarQube Cloud** or **SonarQube Server**. Diwan does not embed a Sonar instance; you bring the project and the token.

## 1. Create the Sonar project

1. Open [SonarQube Cloud](https://sonarcloud.io/projects/create) (or your SonarQube Server) and create a project for this repository.
2. Choose analysis with **GitHub Actions** when the product tutorial offers it.
3. Copy the **project key** and, for Cloud, the **organization key**.

## 2. GitHub Actions secrets and variables

Repository → **Settings** → **Secrets and variables** → **Actions**:

| Kind | Name | Value |
|---|---|---|
| Secret | `SONAR_TOKEN` | Analysis token from Cloud or Server ([Cloud tokens](https://docs.sonarsource.com/sonarqube-cloud/managing-your-account/managing-tokens/); [Server tokens](https://docs.sonarsource.com/sonarqube-server/latest/user-guide/managing-tokens/)) |
| Variable | `SONAR_PROJECT_KEY` | Project key from step 1 |
| Variable | `SONAR_ORGANIZATION` | Cloud organization key only. Leave unset for Server |
| Variable | `SONAR_HOST_URL` | Server base URL only (for example `https://sonar.example.com`). Leave unset for Cloud |

The workflow runs only when `SONAR_PROJECT_KEY` is set. Until then the `sonarqube` check is skipped.

## 3. Confirm

1. Push to `main` or open a pull request.
2. The `sonarqube` job on the self-hosted Linux runners should install Node from `.nvmrc`, run the scanner, and upload to your Sonar project.
3. Open the project in Cloud or Server and confirm the latest analysis.

Self-hosted runners need `unzip`, `curl`, `gpg`, and `dirmngr` on `PATH` ([action prerequisites](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/ci-based-analysis/github-actions-for-sonarcloud)). The workflow installs `gnupg` and `dirmngr` via `apt-get` when they are missing (passwordless `sudo` on the runner). Prefer baking them into the runner image so every job does not need that step.

## 4. What this does not replace

CodeQL (DIW-747), Diwan Semgrep rules, gitleaks, and osv-scanner stay the repository’s CI security gates. SonarQube is an additional quality and security dashboard; do not drop those controls when Sonar is green.
