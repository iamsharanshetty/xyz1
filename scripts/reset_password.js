
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const userId = '673353fe-561b-4cd7-a2db-15b5d79889e9'; // testuser@example.com

if (!supabaseUrl || !supabaseKey) {
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function resetPassword() {
    const { data, error } = await supabase.auth.admin.updateUserById(
        userId,
        { password: 'password123' }
    );

    if (error) {
        console.error('Error resetting password:', error);
    } else {
        console.log('Password reset successfully for testuser@example.com');
    }
}

resetPassword();
