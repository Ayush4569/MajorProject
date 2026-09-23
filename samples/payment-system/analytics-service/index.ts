export async function logPaymentAnalytics(paymentId: string) {
  const res = await fetch(`http://localhost:4000/payments/${paymentId}`);
  const data = await res.json();

  const { status, amount } = data;
  
  if (status === 'completed') {
    console.log(`[Analytics] Recorded revenue: $${amount}`);
  } else {
    console.log(`[Analytics] Payment ${paymentId} not completed, status is: ${status}`);
  }
}
