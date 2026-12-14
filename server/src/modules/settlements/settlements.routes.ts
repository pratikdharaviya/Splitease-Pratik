import type { ApiSuccess, SettlementDTO } from '@spliteasy/shared';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { GroupModel } from '../../models/Group.js';
import { SettlementModel } from '../../models/Settlement.js';
import { AppError } from '../../utils/AppError.js';
import { getObjectIdParam, toObjectId } from '../../utils/objectId.js';
import { logActivity } from '../activity/activity.service.js';
import {
  loadGroupForMember,
  mapSettlementDTO,
  type LeanSettlementPopulated,
  type PopulatedUser,
} from '../groups/group.helpers.js';
import { createNotifications } from '../notifications/notification.service.js';

const createSettlementSchema = z.object({
  fromUserId: z.string().min(1, 'Select who paid.'),
  toUserId: z.string().min(1, 'Select who received payment.'),
  amountPaise: z
    .number()
    .int('Amount must be stored in whole paise/cents.')
    .positive('Settlement amount must be greater than zero.')
    .max(100_000_000_00, 'Amount is too large.'),
  reference: z.string().trim().max(80).optional(),
  note: z.string().trim().max(240).optional(),
  settledAt: z.string().datetime({ offset: true }).or(z.string().date()).optional(),
});

async function populateSettlement(id: unknown): Promise<SettlementDTO> {
  const populated = await SettlementModel.findById(id)
    .populate<{ fromUser: PopulatedUser }>('fromUser', 'name email')
    .populate<{ toUser: PopulatedUser }>('toUser', 'name email')
    .lean();

  if (!populated) {
    throw new AppError('Settlement could not be loaded.', 500);
  }
  return mapSettlementDTO(populated as unknown as LeanSettlementPopulated);
}

export const settlementsRouter = Router();

settlementsRouter.get(
  '/groups/:groupId/settlements',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<SettlementDTO[]>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    await loadGroupForMember(groupId, req.user!.id);

    const docs = await SettlementModel.find({ groupId })
      .sort({ settledAt: -1, createdAt: -1 })
      .populate<{ fromUser: PopulatedUser }>('fromUser', 'name email')
      .populate<{ toUser: PopulatedUser }>('toUser', 'name email')
      .lean();

    res.status(200).json({
      success: true,
      data: docs.map((doc) => mapSettlementDTO(doc as unknown as LeanSettlementPopulated)),
    });
  },
);

// Direct confirmed settlement record
settlementsRouter.post(
  '/groups/:groupId/settlements',
  requireAuth,
  validateBody(createSettlementSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<SettlementDTO>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);

    const { fromUserId, toUserId, amountPaise, reference, note, settledAt } = req.body as {
      fromUserId: string;
      toUserId: string;
      amountPaise: number;
      reference?: string;
      note?: string;
      settledAt?: string;
    };

    if (fromUserId === toUserId) {
      throw new AppError(
        'Payer and recipient must be two different people.',
        400,
        'INVALID_SETTLEMENT',
      );
    }

    const memberIds = new Set(group.members.map((m) => String(m.user)));
    if (!memberIds.has(fromUserId) || !memberIds.has(toUserId)) {
      throw new AppError('Both members must belong to this group.', 400, 'INVALID_MEMBER');
    }

    const parsedDate = settledAt ? new Date(settledAt) : new Date();
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AppError('Invalid settlement date.', 400, 'VALIDATION_ERROR');
    }

    const created = await SettlementModel.create({
      groupId,
      fromUser: toObjectId(fromUserId, 'fromUserId'),
      toUser: toObjectId(toUserId, 'toUserId'),
      amountPaise,
      currency: group.currency,
      status: 'confirmed',
      reference: reference ?? '',
      note: note ?? '',
      settledAt: parsedDate,
      confirmedAt: new Date(),
      createdBy: toObjectId(userId),
    });

    await GroupModel.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } });

    const dto = await populateSettlement(created._id);
    await logActivity({
      groupId,
      actorId: userId,
      actorName: req.user!.name,
      action: 'settlement_recorded',
      summary: `${dto.from.name} paid ${dto.to.name}`,
      amountPaise,
      currency: group.currency,
    });

    await createNotifications({
      recipientIds: [fromUserId, toUserId],
      excludeUserId: userId,
      type: 'payment_confirmed',
      title: `Payment recorded · ${group.name}`,
      message: `${dto.from.name} paid ${dto.to.name} ${(amountPaise / 100).toFixed(2)} ${group.currency}.`,
      groupId,
    });

    res.status(201).json({ success: true, data: dto });
  },
);

// Two-step verification workflow: report payment (pending receiver confirmation)
settlementsRouter.post(
  '/groups/:groupId/settlements/report-payment',
  requireAuth,
  validateBody(createSettlementSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<SettlementDTO>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);

    const { fromUserId, toUserId, amountPaise, reference, note, settledAt } = req.body as {
      fromUserId: string;
      toUserId: string;
      amountPaise: number;
      reference?: string;
      note?: string;
      settledAt?: string;
    };

    if (fromUserId === toUserId) {
      throw new AppError(
        'Payer and recipient must be two different people.',
        400,
        'INVALID_SETTLEMENT',
      );
    }

    const memberIds = new Set(group.members.map((m) => String(m.user)));
    if (!memberIds.has(fromUserId) || !memberIds.has(toUserId)) {
      throw new AppError('Both members must belong to this group.', 400, 'INVALID_MEMBER');
    }

    const parsedDate = settledAt ? new Date(settledAt) : new Date();
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AppError('Invalid settlement date.', 400, 'VALIDATION_ERROR');
    }

    const created = await SettlementModel.create({
      groupId,
      fromUser: toObjectId(fromUserId, 'fromUserId'),
      toUser: toObjectId(toUserId, 'toUserId'),
      amountPaise,
      currency: group.currency,
      status: 'pending',
      reference: reference ?? '',
      note: note ?? '',
      settledAt: parsedDate,
      confirmedAt: null,
      createdBy: toObjectId(userId),
    });

    await GroupModel.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } });

    const dto = await populateSettlement(created._id);
    await logActivity({
      groupId,
      actorId: userId,
      actorName: req.user!.name,
      action: 'settlement_reported',
      summary: `${dto.from.name} reported a payment to ${dto.to.name} (awaiting confirmation)`,
      amountPaise,
      currency: group.currency,
    });

    await createNotifications({
      recipientIds: [toUserId],
      excludeUserId: userId,
      type: 'payment_reported',
      title: `Confirm payment · ${group.name}`,
      message: `${dto.from.name} reported paying ${(amountPaise / 100).toFixed(2)} ${group.currency}${reference ? ` (Ref: ${reference})` : ''}.`,
      groupId,
    });

    res.status(201).json({ success: true, data: dto });
  },
);

settlementsRouter.post(
  '/groups/:groupId/settlements/:settlementId/confirm',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<SettlementDTO>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const settlementId = getObjectIdParam(req, 'settlementId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);

    const settlement = await SettlementModel.findOne({ _id: settlementId, groupId });
    if (!settlement) {
      throw new AppError('Settlement not found.', 404, 'SETTLEMENT_NOT_FOUND');
    }

    if (settlement.status !== 'pending') {
      throw new AppError('Only pending payment reports can be confirmed.', 409, 'INVALID_STATUS');
    }

    if (String(settlement.toUser) !== userId) {
      throw new AppError('Only the payment recipient can confirm receipt.', 403, 'FORBIDDEN');
    }

    settlement.status = 'confirmed';
    settlement.confirmedAt = new Date();
    await settlement.save();
    await GroupModel.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } });

    const dto = await populateSettlement(settlement._id);
    await logActivity({
      groupId,
      actorId: userId,
      actorName: req.user!.name,
      action: 'settlement_confirmed',
      summary: `${dto.to.name} confirmed receipt from ${dto.from.name}`,
      amountPaise: dto.amountPaise,
      currency: group.currency,
    });

    await createNotifications({
      recipientIds: [dto.from.id],
      type: 'payment_confirmed',
      title: `Payment confirmed · ${group.name}`,
      message: `${dto.to.name} confirmed your payment of ${(dto.amountPaise / 100).toFixed(2)} ${group.currency}.`,
      groupId,
    });

    res.status(200).json({ success: true, data: dto });
  },
);

settlementsRouter.post(
  '/groups/:groupId/settlements/:settlementId/cancel',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<SettlementDTO>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const settlementId = getObjectIdParam(req, 'settlementId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);

    const settlement = await SettlementModel.findOne({ _id: settlementId, groupId });
    if (!settlement) {
      throw new AppError('Settlement not found.', 404, 'SETTLEMENT_NOT_FOUND');
    }

    if (settlement.status !== 'pending') {
      throw new AppError('Only pending payment reports can be cancelled.', 409, 'INVALID_STATUS');
    }

    const isParticipant =
      String(settlement.fromUser) === userId || String(settlement.toUser) === userId;
    if (!isParticipant) {
      throw new AppError(
        'Only the payer or recipient can cancel this payment report.',
        403,
        'FORBIDDEN',
      );
    }

    settlement.status = 'cancelled';
    await settlement.save();

    const dto = await populateSettlement(settlement._id);
    await logActivity({
      groupId,
      actorId: userId,
      actorName: req.user!.name,
      action: 'settlement_cancelled',
      summary: `${req.user!.name} cancelled pending payment (${dto.from.name} → ${dto.to.name})`,
      amountPaise: dto.amountPaise,
      currency: group.currency,
    });

    await createNotifications({
      recipientIds: [dto.from.id, dto.to.id],
      excludeUserId: userId,
      type: 'payment_cancelled',
      title: `Payment report cancelled · ${group.name}`,
      message: `${req.user!.name} cancelled the pending payment report of ${(dto.amountPaise / 100).toFixed(2)} ${group.currency}.`,
      groupId,
    });

    res.status(200).json({ success: true, data: dto });
  },
);

settlementsRouter.delete(
  '/groups/:groupId/settlements/:settlementId',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<{ deleted: true }>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const settlementId = getObjectIdParam(req, 'settlementId');
    const { group } = await loadGroupForMember(groupId, req.user!.id);

    const deleted = await SettlementModel.findOneAndDelete({ _id: settlementId, groupId });
    if (!deleted) {
      throw new AppError('Settlement not found in this group.', 404, 'SETTLEMENT_NOT_FOUND');
    }

    await GroupModel.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } });

    await logActivity({
      groupId,
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'settlement_deleted',
      summary: `${req.user!.name} removed a recorded settlement`,
      amountPaise: deleted.amountPaise,
      currency: group.currency,
    });

    res.status(200).json({
      success: true,
      data: { deleted: true },
    });
  },
);
