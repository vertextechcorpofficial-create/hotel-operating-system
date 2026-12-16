import { NextResponse } from 'next/server';
import { generatePm, withMaintenance } from '../_lib';

const generate = async (userId: number) => NextResponse.json({ success: true, created: await generatePm(userId) });

export async function POST(request: Request) {
    // A scheduled job sends the Directus static token; the button uses the login cookie.
    const token = process.env.DIRECTUS_STATIC_TOKEN;
    if (token && request.headers.get('authorization') === `Bearer ${token}`) return generate(0);
    return withMaintenance(generate);
}
