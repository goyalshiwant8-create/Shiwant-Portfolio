// Web3Forms blocks server-side POST requests from Vercel/data-center IPs with
// Cloudflare HTTP 403 on free plans. Its access_key is designed for public
// client-side browser submissions, so this endpoint exposes the configured
// key via GET and the browser posts directly to https://api.web3forms.com/submit.
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      message: "Method not allowed. Refresh the page and try again."
    });
  }

  const accessKey = (process.env.WEB3FORMS_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();

  if (!accessKey) {
    return res.status(500).json({
      success: false,
      message: "Server email configuration is missing (WEB3FORMS_KEY)."
    });
  }

  if (!UUID_REGEX.test(accessKey)) {
    return res.status(500).json({
      success: false,
      message: "Server email key (WEB3FORMS_KEY) is not a valid UUID."
    });
  }

  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({
    success: true,
    accessKey
  });
}
