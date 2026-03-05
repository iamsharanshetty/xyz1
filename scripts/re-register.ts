// @ts-nocheck
async function run() {
    console.log("Attempting first-user registration via REST API...")
    try {
        const response = await fetch('http://localhost:3000/api/users/first-register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                email: 'test@alenta.ai',
                password: 'Password123!',
            }),
        })

        const text = await response.text()
        console.log("Status:", response.status)
        console.log("Response:", text)
    } catch (err) {
        console.error("Fetch failed:")
        console.error(err)
    }
}

run()
