import { NextRequest, NextResponse } from 'next/server';

const FEEDBACK_RECIPIENT = 'deepak.panyam@loka-ai.in';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const userName = String(body?.userName || 'POPOI User').trim();
    const userEmail = String(body?.userEmail || '').trim();
    const message = String(body?.message || '').trim();

    if (!message) {
      return NextResponse.json({ error: 'Feedback message is required.' }, { status: 400 });
    }
    if (!userEmail || !userEmail.includes('@')) {
      return NextResponse.json({ error: 'A valid user email address is required.' }, { status: 400 });
    }

    const subject = `[POPOI Feedback] From ${userName} (${userEmail})`;
    const textBody = [
      `POPOI User Feedback`,
      `-------------------`,
      `From User: ${userName}`,
      `User Email: ${userEmail}`,
      `Sent At: ${new Date().toISOString()}`,
      ``,
      `Feedback / Suggestion:`,
      message,
    ].join('\n');

    // If Resend API key is configured, deliver directly via Resend
    if (process.env.RESEND_API_KEY) {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.FEEDBACK_FROM_EMAIL || 'POPOI Feedback <onboarding@resend.dev>',
          to: [FEEDBACK_RECIPIENT],
          reply_to: userEmail,
          subject,
          text: textBody,
        }),
      });

      if (resendRes.ok) {
        return NextResponse.json({
          ok: true,
          delivered: true,
          recipient: FEEDBACK_RECIPIENT,
          mode: 'resend',
        });
      }
    }

    // Optional webhook forwarding if configured
    if (process.env.FEEDBACK_WEBHOOK_URL) {
      await fetch(process.env.FEEDBACK_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: FEEDBACK_RECIPIENT,
          fromName: userName,
          fromEmail: userEmail,
          subject,
          message,
          sentAt: new Date().toISOString(),
        }),
      }).catch(() => {});
    }

    console.info('[POPOI Feedback]', { to: FEEDBACK_RECIPIENT, userName, userEmail, message });

    return NextResponse.json({
      ok: true,
      delivered: false,
      recipient: FEEDBACK_RECIPIENT,
      mode: 'mailto_fallback',
      subject,
      body: textBody,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to submit feedback' },
      { status: 500 }
    );
  }
}
