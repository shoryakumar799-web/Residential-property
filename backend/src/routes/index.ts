import { Router } from 'express';
import { adminRouter } from '../modules/admin/admin.routes';
import { agencyRouter } from '../modules/agency/agency.routes';
import { authRouter } from '../modules/auth/auth.routes';
import { buyerRouter } from '../modules/buyer/buyer.routes';
import { messagingRouter } from '../modules/messaging/messaging.routes';
import { miscRouter } from '../modules/misc/misc.routes';
import { paymentRouter } from '../modules/payments/payment.routes';
import { propertyRouter } from '../modules/properties/property.routes';
import { sellerRouter } from '../modules/seller/seller.routes';

export const api = Router();
api.use('/auth', authRouter);
api.use('/properties', propertyRouter);
api.use('/seller', sellerRouter);
api.use('/agency', agencyRouter);
api.use('/conversations', messagingRouter);
api.use('/admin', adminRouter);
api.use('/', buyerRouter); // /properties/:id/favorite|inquiries|visits|reviews, /me/*, /reports
api.use('/', paymentRouter); // /plans, /promotions/*, /payments/*
api.use('/', miscRouter); // /amenities, /notifications, /verifications
