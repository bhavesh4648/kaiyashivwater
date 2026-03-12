import { schedule } from '@netlify/functions';

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;

// This cron job runs automatically every day at Midnight (00:00)
export const handler = schedule('0 0 * * *', async () => {
  console.log('Running Supabase keep-alive ping...');

  if (!supabaseUrl || !supabaseKey) {
    console.log('Missing Supabase credentials, skipping ping.');
    return { statusCode: 200 };
  }

  try {
    // Make a lightweight REST API request to the database to reset the 7-day inactivity timer
    const response = await fetch(`${supabaseUrl}/rest/v1/tanker_sizes?select=id&limit=1`, {
      method: 'GET',
      headers: {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`
      }
    });

    if (response.ok) {
      console.log('Supabase ping successful. Database is awake and active.');
    } else {
      console.error('Supabase ping failed with status:', response.statusText);
    }
  } catch (error) {
    console.error('Error pinging Supabase:', error);
  }

  return { statusCode: 200 };
});
