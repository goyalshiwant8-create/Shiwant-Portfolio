export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      message: "Method not allowed"
    });
  }

  try {
    console.log("WEB3FORMS_KEY exists:", !!process.env.WEB3FORMS_KEY);
    const { name, email, message } = req.body;

    const response = await fetch(
      "https://api.web3forms.com/submit",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          access_key: process.env.WEB3FORMS_KEY,
          subject: `New Portfolio Dispatch from ${name}`,
          from_name: "Shiwant Goyal Portfolio",
          name,
          email,
          message
        })
      }
    );

    const data = await response.json();
    console.log("Web3Forms Response:", data);


    return res.status(200).json(data);

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
}