# EmailJS setup for Cloud Functions

1. In the EmailJS dashboard, rotate the Private Key because the previously shared key was exposed in a chat. Do not reuse the exposed key.
2. In EmailJS Account > Security, allow API requests from non-browser applications (server-side or hybrid access), as required by EmailJS.
3. Copy `.env.example` to `.env` for local Functions Emulator use. It contains the Service ID, Template ID and Public Key only.
4. Set the rotated Private Key as a Firebase Functions secret. Run this from the repository root:

   ```sh
   firebase functions:secrets:set EMAILJS_PRIVATE_KEY --project gen-lang-client-0403862543
   ```

   Paste the newly rotated Private Key only into the CLI prompt. Do not paste it into GitHub, source files, chat, or `.env`.
5. The `sendRegistrationOtp` function reads the secret at runtime and sends it to EmailJS as `accessToken`.

The secret is not deployed until Cloud Functions are deployed. Deploying Functions requires the Blaze billing plan. The emulator can use a local secret configuration for development; do not commit local secret files.
