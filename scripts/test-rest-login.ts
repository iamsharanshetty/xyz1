// @ts-nocheck
async function run() {
    console.log("Attempting REST API login (127.0.0.1)...")
    try {
        const response = await fetch('http://127.0.0.1:3000/api/users/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                email: 'admin@alenta.ai',
                password: 'Password123!',
            }),
        })

        const text = await response.text()
        console.log("Status:", response.status)
        try {
            const json = JSON.parse(text)
            console.log("Response JSON:", JSON.stringify(json, null, 2))
        } catch (e) {
            console.log("Response Text (Not JSON):", text)
        }
    } catch (err) {
        console.error("Fetch failed:")
        console.error(err)
    }
}

run()
