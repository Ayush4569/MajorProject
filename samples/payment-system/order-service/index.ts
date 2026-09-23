import axios from 'axios';

export async function processOrderPayment(orderId: string, paymentId: string) {
  try {
    const response = await axios.get(`http://localhost:4000/payments/${paymentId}`);
    const payment = response.data;
    
    // Checks status field directly
    if (payment.status === 'completed') {
      console.log(`Order ${orderId} successfully processed payment ${paymentId}`);
      return { success: true, orderId, paymentStatus: payment.status };
    } else if (payment.status === 'pending') {
      console.log(`Order ${orderId} payment is still pending`);
      return { success: false, reason: 'PAYMENT_PENDING' };
    }
    
    return { success: false, reason: 'PAYMENT_FAILED' };
  } catch (error) {
    console.error('Error fetching payment status:', error);
    throw error;
  }
}
