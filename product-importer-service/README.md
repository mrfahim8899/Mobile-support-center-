# Mobile Support Center — Product Importer Cloud Run service

This service is invoked only by Cloud Tasks using an OIDC identity token. It accepts one allowlisted HTTPS product URL, extracts Product JSON-LD/OpenGraph/HTML, optionally renders the page with Playwright, converts eligible images to WebP with Sharp, and stores them in Firebase Storage under `product-images/importer/`.

## Required environment
- `FIRESTORE_DATABASE_ID`
- `PRODUCT_IMPORT_ALLOWED_HOSTS` (comma-separated exact domains; MVP default is `oraimoshop.com`)
- `CLOUD_RUN_URL` (service URL; used as OIDC audience)
- `TASK_INVOKER_SERVICE_ACCOUNT` (Cloud Tasks OIDC service-account email)
- `FIREBASE_STORAGE_BUCKET` (for example `gen-lang-client-0403862543.firebasestorage.app`)

## Deploy prerequisites
Enable Cloud Run, Cloud Tasks, Firestore and Artifact Registry APIs. Create a queue and a dedicated service account. Deploy this folder as a Cloud Run service with authentication required; grant the task service account `roles/run.invoker`, and the runtime service account only the Firestore access it needs. Configure the Cloud Tasks queue to target `POST /tasks/import-product` and send an OIDC token with the dedicated service account.

No Firebase/Cloud Run deployment or billing setting is changed by this repository change. CAPTCHA, 403 and rate-limit responses are not bypassed.


## Cloud Tasks queue configuration (MVP)
Create a dedicated queue with bounded concurrency and retry/backoff (for transient 5xx only):
\`\`\`bash
gcloud tasks queues create msc-product-import --location=asia-south1 --max-attempts=5 --max-concurrent-dispatches=2 --max-dispatches-per-second=0.5 --min-backoff=10s --max-backoff=300s --max-doublings=4
\`\`\`
Cloud Run should be deployed with authentication required, 2 GiB memory, 2 vCPU, a dedicated runtime service account, and a bounded request timeout. Grant the Cloud Tasks OIDC service account \`roles/run.invoker\` on this service. Grant the Firebase Functions runtime service account \`roles/iam.serviceAccountUser\` on the OIDC service account. Grant the Cloud Run runtime service account Firestore access and `roles/storage.objectCreator` and `roles/storage.objectViewer` on the Firebase Storage bucket. Do not use a default broad Editor role.

The Firebase Functions parameters required at deploy time are \`PRODUCT_IMPORT_SERVICE_URL\`, \`PRODUCT_IMPORT_TASK_SERVICE_ACCOUNT\`, and optionally \`PRODUCT_IMPORT_ALLOWED_HOSTS\`. The project/database and queue location/name have defaults in code/config. After Cloud Run is deployed, set \`CLOUD_RUN_URL\` and \`TASK_INVOKER_SERVICE_ACCOUNT\` on the service to the exact service URL and OIDC identity. Configure Cloud Tasks retry policy at queue level; source 403/CAPTCHA is acknowledged as a manual-entry result, not retried or bypassed.

**No infrastructure, Billing Account, Firestore data, Firebase Rules deployment, Cloud Run service, or Cloud Tasks queue is created by the GitHub code change itself.**
