import { fetchWebsiteBranding } from "./lib/services/branding";

async function test() {
  const url = "https://irvinenailsirvine.com/";
  console.log(`Testing branding for: ${url}`);
  const data = await fetchWebsiteBranding(url);
  console.log("Extracted Branding:", JSON.stringify(data, null, 2));
}

test();
