import express, { Request, Response } from 'express';

const app = express();
app.use(express.json());

interface PaymentResponse {
  id: string;
  status: string;
  amount: number;
  currency: string;
}

// GET Payment by ID
app.get('/payments/:id', (req: Request, res: Response) => {
  const payment: PaymentResponse = {
    id: req.params.id,
    status: 'completed',
    amount: 150.0,
    currency: 'USD'
  };
  res.json(payment);
});

// POST Create Payment
app.post('/payments', (req: Request, res: Response) => {
  const newPayment = {
    id: 'pay_999',
    status: 'pending',
    amount: req.body.amount || 100
  };
  res.status(201).json(newPayment);
});

// GET Payment Status (legacy endpoint)
app.get('/payments/:id/status', (req: Request, res: Response) => {
  res.json({ id: req.params.id, status: 'processed' });
});

app.listen(4000, () => {
  console.log('Payment Service running on port 4000');
});
