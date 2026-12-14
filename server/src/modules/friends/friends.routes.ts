import type {
  ApiSuccess,
  CurrencyCode,
  FriendBalanceDTO,
  FriendGroupBreakdown,
} from '@spliteasy/shared';
import { Router, type Response } from 'express';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { GroupModel } from '../../models/Group.js';
import { toObjectId } from '../../utils/objectId.js';
import { computePersistedGroupState } from '../groups/group.helpers.js';

export const friendsRouter = Router();

friendsRouter.get(
  '/',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<FriendBalanceDTO[]>>) => {
    const userId = req.user!.id;
    const primaryCurrency = req.user!.defaultCurrency;

    const groups = await GroupModel.find({
      'members.user': toObjectId(userId),
      $or: [{ archived: false }, { archived: { $exists: false } }],
    }).lean();

    const states = await Promise.all(
      groups.map(async (group) => ({
        group,
        state: await computePersistedGroupState(group._id),
      })),
    );

    const byFriend = new Map<
      string,
      {
        userId: string;
        name: string;
        email: string;
        upiId: string;
        groups: FriendGroupBreakdown[];
        currencies: Set<CurrencyCode>;
        primaryNetPaise: number;
      }
    >();

    for (const { group, state } of states) {
      // Pairwise direct balance between current user and each peer inside this group
      // (derived from raw transfers so every group shows exact bilateral status)
      for (const member of state.members) {
        if (member.userId === userId) continue;

        let record = byFriend.get(member.userId);
        if (!record) {
          record = {
            userId: member.userId,
            name: member.name,
            email: member.email,
            upiId: member.upiId,
            groups: [],
            currencies: new Set(),
            primaryNetPaise: 0,
          };
          byFriend.set(member.userId, record);
        }

        const rawToMe = state.rawTransfers.find(
          (t) => t.fromUserId === member.userId && t.toUserId === userId,
        );
        const rawFromMe = state.rawTransfers.find(
          (t) => t.fromUserId === userId && t.toUserId === member.userId,
        );
        const groupNet = (rawToMe?.amountPaise ?? 0) - (rawFromMe?.amountPaise ?? 0);

        record.groups.push({
          groupId: String(group._id),
          groupName: group.name,
          currency: group.currency,
          netBalancePaise: groupNet,
        });
        record.currencies.add(group.currency);
        if (group.currency === primaryCurrency) {
          record.primaryNetPaise += groupNet;
        }
      }
    }

    const friends: FriendBalanceDTO[] = [...byFriend.values()]
      .map((f) => ({
        userId: f.userId,
        name: f.name,
        email: f.email,
        upiId: f.upiId,
        sharedGroupsCount: f.groups.length,
        netBalancePaise: f.primaryNetPaise,
        currency: primaryCurrency,
        hasMixedCurrencies: f.currencies.size > 1,
        groups: f.groups,
      }))
      .sort(
        (a, b) =>
          Math.abs(b.netBalancePaise) - Math.abs(a.netBalancePaise) || a.name.localeCompare(b.name),
      );

    res.status(200).json({
      success: true,
      data: friends,
    });
  },
);
