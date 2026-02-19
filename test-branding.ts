import { fetchWebsiteBranding } from "./lib/services/branding";

async function test() {
  const url = "https://noroozclinic.com";
  console.log("Fetching branding for:", url);
  const data = await fetchWebsiteBranding(url);
  console.log("Result:", JSON.stringify(data, null, 2));
}

test();
