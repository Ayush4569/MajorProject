import express from 'express';
import axios from 'axios';

const app = express();

app.get('/users/:id/billing', async (req, res) => {
  const userId = req.params.id;
  const paymentRes = await axios.get(`http://localhost:4000/payments/pay_123/status`);
  const statusInfo = paymentRes.data;
  
  res.json({
    userId,
    billingStatus: statusInfo.status
  });
});

app.listen(4001, () => {
  console.log('User Service running on port 4001');
});
