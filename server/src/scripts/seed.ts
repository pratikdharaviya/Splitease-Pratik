import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { ActivityLogModel } from '../models/ActivityLog.js';
import { ExpenseCommentModel } from '../models/ExpenseComment.js';
import { ExpenseModel } from '../models/Expense.js';
import { GroupModel } from '../models/Group.js';
import { NotificationModel } from '../models/Notification.js';
import { RecurringRuleModel } from '../models/RecurringRule.js';
import { SettlementModel } from '../models/Settlement.js';
import { UserModel } from '../models/User.js';

const DEMO_PASSWORD = 'DemoPass123!';

async function upsertDemoUser(input: {
  name: string;
  email: string;
  upiId: string;
  passwordHash: string;
}) {
  const existing = await UserModel.findOne({ email: input.email });
  if (existing) {
    if (!existing.isDemo) {
      existing.isDemo = true;
      await existing.save();
    }
    return existing;
  }

  return UserModel.create({
    name: input.name,
    email: input.email,
    upiId: input.upiId,
    defaultCurrency: 'INR',
    isDemo: true,
    passwordHash: input.passwordHash,
  });
}

function daysAgo(days: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

function daysFromNow(days: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

async function cleanupLegacyDemoRecords(): Promise<void> {
  const legacyEmails = ['ananya@spliteasy.demo', 'rohan@spliteasy.demo', 'meera@spliteasy.demo'];
  const oldDemoUsers = await UserModel.find({
    $or: [
      { email: { $in: legacyEmails } },
      {
        email: {
          $regex: /@spliteasy\.demo$/i,
          $nin: [
            'alex@spliteasy.demo',
            'maya@spliteasy.demo',
            'kabir@spliteasy.demo',
            'neha@spliteasy.demo',
          ],
        },
      },
    ],
  })
    .select('_id')
    .lean();

  if (oldDemoUsers.length === 0) return;
  const oldIds = oldDemoUsers.map((u) => u._id);
  const oldGroups = await GroupModel.find({ createdBy: { $in: oldIds } })
    .select('_id')
    .lean();
  const oldGroupIds = oldGroups.map((g) => g._id);

  if (oldGroupIds.length > 0) {
    await Promise.all([
      ExpenseModel.deleteMany({ groupId: { $in: oldGroupIds } }),
      ExpenseCommentModel.deleteMany({ groupId: { $in: oldGroupIds } }),
      SettlementModel.deleteMany({ groupId: { $in: oldGroupIds } }),
      RecurringRuleModel.deleteMany({ groupId: { $in: oldGroupIds } }),
      ActivityLogModel.deleteMany({ groupId: { $in: oldGroupIds } }),
      NotificationModel.deleteMany({ groupId: { $in: oldGroupIds } }),
      GroupModel.deleteMany({ _id: { $in: oldGroupIds } }),
    ]);
  }
  await NotificationModel.deleteMany({ recipient: { $in: oldIds } });
  await UserModel.deleteMany({ _id: { $in: oldIds } });
  console.log(`Removed ${oldDemoUsers.length} legacy demo user(s) and their sample data.`);
}

async function seed(): Promise<void> {
  await connectDatabase(env.MONGO_URI);
  console.log('Connected to MongoDB for seeding...');

  await cleanupLegacyDemoRecords();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const [alex, maya, kabir, neha] = await Promise.all([
    upsertDemoUser({
      name: 'Alex Carter',
      email: 'alex@spliteasy.demo',
      upiId: 'alex.demo@okaxis',
      passwordHash,
    }),
    upsertDemoUser({
      name: 'Maya Verma',
      email: 'maya@spliteasy.demo',
      upiId: 'maya.demo@okicici',
      passwordHash,
    }),
    upsertDemoUser({
      name: 'Kabir Rao',
      email: 'kabir@spliteasy.demo',
      upiId: 'kabir.demo@okhdfcbank',
      passwordHash,
    }),
    upsertDemoUser({
      name: 'Neha Nair',
      email: 'neha@spliteasy.demo',
      upiId: 'neha.demo@oksbi',
      passwordHash,
    }),
  ]);

  const existingFlat = await GroupModel.findOne({
    name: 'Flat 4B — Rent & Bills',
    createdBy: alex._id,
  });

  if (existingFlat) {
    console.log('Demo groups already exist — skipping duplicate inserts.');
  } else {
    const flatShareToken = randomBytes(16).toString('hex');
    const flat = await GroupModel.create({
      name: 'Flat 4B — Rent & Bills',
      description: 'Monthly rent, Wi-Fi, electricity, groceries, and house supplies',
      currency: 'INR',
      inviteCode: 'FLAT4B26',
      archived: false,
      monthlyBudgetPaise: 4500000, // ₹45,000.00 monthly budget
      shareEnabled: true,
      shareToken: flatShareToken,
      createdBy: alex._id,
      members: [
        { user: alex._id, role: 'owner', joinedAt: daysAgo(45) },
        { user: maya._id, role: 'member', joinedAt: daysAgo(44) },
        { user: kabir._id, role: 'member', joinedAt: daysAgo(44) },
        { user: neha._id, role: 'member', joinedAt: daysAgo(44) },
      ],
    });

    const createdExpenses = await ExpenseModel.insertMany([
      {
        groupId: flat._id,
        description: 'Monthly Flat Rent',
        category: 'rent',
        amountPaise: 3200000, // ₹32,000.00
        currency: 'INR',
        paidBy: maya._id,
        splitType: 'percentage',
        splits: [
          { user: alex._id, amountPaise: 800000, percentage: 25 },
          { user: maya._id, amountPaise: 800000, percentage: 25 },
          { user: kabir._id, amountPaise: 800000, percentage: 25 },
          { user: neha._id, amountPaise: 800000, percentage: 25 },
        ],
        incurredAt: daysAgo(12),
        notes: 'Transferred to landlord via NEFT',
        deletedAt: null,
        createdBy: maya._id,
      },
      {
        groupId: flat._id,
        description: 'Fiber Broadband Wi-Fi',
        category: 'utilities',
        amountPaise: 117900, // ₹1,179.00
        currency: 'INR',
        paidBy: alex._id,
        splitType: 'equal',
        splits: [
          { user: alex._id, amountPaise: 29475 },
          { user: maya._id, amountPaise: 29475 },
          { user: kabir._id, amountPaise: 29475 },
          { user: neha._id, amountPaise: 29475 },
        ],
        incurredAt: daysAgo(9),
        notes: '200 Mbps monthly plan',
        deletedAt: null,
        createdBy: alex._id,
      },
      {
        groupId: flat._id,
        description: 'Electricity Bill',
        category: 'utilities',
        amountPaise: 248000, // ₹2,480.00
        currency: 'INR',
        paidBy: kabir._id,
        splitType: 'shares',
        splits: [
          { user: alex._id, amountPaise: 49600, shares: 1 },
          { user: maya._id, amountPaise: 99200, shares: 2 },
          { user: kabir._id, amountPaise: 49600, shares: 1 },
          { user: neha._id, amountPaise: 49600, shares: 1 },
        ],
        incurredAt: daysAgo(7),
        notes: 'Master bedroom AC counted as 2 shares',
        deletedAt: null,
        createdBy: kabir._id,
      },
      {
        groupId: flat._id,
        description: 'Weekly Groceries & Milk',
        category: 'groceries',
        amountPaise: 186500, // ₹1,865.00
        currency: 'INR',
        paidBy: neha._id,
        splitType: 'equal',
        splits: [
          { user: alex._id, amountPaise: 46625 },
          { user: maya._id, amountPaise: 46625 },
          { user: kabir._id, amountPaise: 46625 },
          { user: neha._id, amountPaise: 46625 },
        ],
        incurredAt: daysAgo(4),
        notes: 'Supermarket run + daily milk',
        deletedAt: null,
        createdBy: neha._id,
      },
      {
        groupId: flat._id,
        description: 'Friday Dinner Out',
        category: 'food',
        amountPaise: 142000, // ₹1,420.00
        currency: 'INR',
        paidBy: alex._id,
        splitType: 'exact',
        splits: [
          { user: alex._id, amountPaise: 38000 },
          { user: maya._id, amountPaise: 34000 },
          { user: kabir._id, amountPaise: 39000 },
          { user: neha._id, amountPaise: 31000 },
        ],
        incurredAt: daysAgo(2),
        notes: 'Starters + main course',
        deletedAt: null,
        createdBy: alex._id,
      },
      {
        groupId: flat._id,
        description: 'Previous Month Groceries',
        category: 'groceries',
        amountPaise: 295000,
        currency: 'INR',
        paidBy: alex._id,
        splitType: 'equal',
        splits: [
          { user: alex._id, amountPaise: 73750 },
          { user: maya._id, amountPaise: 73750 },
          { user: kabir._id, amountPaise: 73750 },
          { user: neha._id, amountPaise: 73750 },
        ],
        incurredAt: daysAgo(38),
        notes: 'Last month pantry stock',
        deletedAt: null,
        createdBy: alex._id,
      },
    ]);

    const dinnerExpense = createdExpenses[4];
    if (dinnerExpense) {
      await ExpenseCommentModel.insertMany([
        {
          groupId: flat._id,
          expenseId: dinnerExpense._id,
          author: maya._id,
          body: 'Thanks for covering this! Included service charge too?',
        },
        {
          groupId: flat._id,
          expenseId: dinnerExpense._id,
          author: alex._id,
          body: 'Yep, split amounts already include tax and tip.',
        },
      ]);
    }

    await SettlementModel.insertMany([
      {
        groupId: flat._id,
        fromUser: kabir._id,
        toUser: maya._id,
        amountPaise: 300000, // ₹3,000.00 confirmed
        currency: 'INR',
        status: 'confirmed',
        reference: 'UTR42908812',
        note: 'Partial rent transfer via UPI',
        settledAt: daysAgo(5),
        confirmedAt: daysAgo(5),
        createdBy: kabir._id,
      },
      {
        groupId: flat._id,
        fromUser: neha._id,
        toUser: alex._id,
        amountPaise: 50000, // ₹500.00 pending confirmation by Alex
        currency: 'INR',
        status: 'pending',
        reference: 'GPay-88412',
        note: 'Paid via UPI QR — please confirm',
        settledAt: daysAgo(1),
        confirmedAt: null,
        createdBy: neha._id,
      },
    ]);

    await RecurringRuleModel.insertMany([
      {
        groupId: flat._id,
        description: 'Monthly Flat Rent',
        category: 'rent',
        amountPaise: 3200000,
        currency: 'INR',
        paidBy: maya._id,
        splitType: 'equal',
        splits: [
          { user: alex._id, amountPaise: 800000 },
          { user: maya._id, amountPaise: 800000 },
          { user: kabir._id, amountPaise: 800000 },
          { user: neha._id, amountPaise: 800000 },
        ],
        frequency: 'monthly',
        nextDueDate: daysFromNow(18),
        active: true,
        lastRunAt: daysAgo(12),
        createdBy: alex._id,
      },
      {
        groupId: flat._id,
        description: 'Fiber Broadband Wi-Fi',
        category: 'utilities',
        amountPaise: 117900,
        currency: 'INR',
        paidBy: alex._id,
        splitType: 'equal',
        splits: [
          { user: alex._id, amountPaise: 29475 },
          { user: maya._id, amountPaise: 29475 },
          { user: kabir._id, amountPaise: 29475 },
          { user: neha._id, amountPaise: 29475 },
        ],
        frequency: 'monthly',
        nextDueDate: daysFromNow(21),
        active: true,
        lastRunAt: daysAgo(9),
        createdBy: alex._id,
      },
    ]);

    await ActivityLogModel.insertMany([
      {
        groupId: flat._id,
        actor: alex._id,
        actorName: alex.name,
        action: 'group_created',
        summary: `${alex.name} created "Flat 4B — Rent & Bills"`,
      },
      {
        groupId: flat._id,
        actor: maya._id,
        actorName: maya.name,
        action: 'expense_added',
        summary: `${maya.name} added "Monthly Flat Rent"`,
        amountPaise: 3200000,
        currency: 'INR',
      },
      {
        groupId: flat._id,
        actor: kabir._id,
        actorName: kabir.name,
        action: 'settlement_confirmed',
        summary: `${maya.name} confirmed receipt from ${kabir.name}`,
        amountPaise: 300000,
        currency: 'INR',
      },
      {
        groupId: flat._id,
        actor: neha._id,
        actorName: neha.name,
        action: 'settlement_reported',
        summary: `${neha.name} reported a payment to ${alex.name} (awaiting confirmation)`,
        amountPaise: 50000,
        currency: 'INR',
      },
    ]);

    await NotificationModel.insertMany([
      {
        recipient: alex._id,
        type: 'payment_reported',
        title: 'Confirm payment · Flat 4B — Rent & Bills',
        message: `${neha.name} reported paying 500.00 INR (Ref: GPay-88412).`,
        groupId: flat._id,
        read: false,
      },
      {
        recipient: alex._id,
        type: 'comment_added',
        title: 'New comment · Flat 4B — Rent & Bills',
        message: `${maya.name} on "Friday Dinner Out": Thanks for covering this! Included service charge too?`,
        groupId: flat._id,
        read: false,
      },
    ]);

    const trip = await GroupModel.create({
      name: 'Hill Station Weekend',
      description: 'Homestay, fuel, meals, and sightseeing splits',
      currency: 'INR',
      inviteCode: 'HILL26A1',
      archived: false,
      monthlyBudgetPaise: 1500000,
      createdBy: alex._id,
      members: [
        { user: alex._id, role: 'owner', joinedAt: daysAgo(15) },
        { user: maya._id, role: 'member', joinedAt: daysAgo(15) },
        { user: kabir._id, role: 'member', joinedAt: daysAgo(15) },
      ],
    });

    await ExpenseModel.insertMany([
      {
        groupId: trip._id,
        description: 'Estate Homestay',
        category: 'travel',
        amountPaise: 750000, // ₹7,500.00
        currency: 'INR',
        paidBy: alex._id,
        splitType: 'equal',
        splits: [
          { user: alex._id, amountPaise: 250000 },
          { user: maya._id, amountPaise: 250000 },
          { user: kabir._id, amountPaise: 250000 },
        ],
        incurredAt: daysAgo(6),
        notes: '2 nights stay',
        deletedAt: null,
        createdBy: alex._id,
      },
      {
        groupId: trip._id,
        description: 'Fuel & Highway Tolls',
        category: 'travel',
        amountPaise: 330000, // ₹3,300.00
        currency: 'INR',
        paidBy: kabir._id,
        splitType: 'equal',
        splits: [
          { user: alex._id, amountPaise: 110000 },
          { user: maya._id, amountPaise: 110000 },
          { user: kabir._id, amountPaise: 110000 },
        ],
        incurredAt: daysAgo(5),
        notes: 'Round trip fuel',
        deletedAt: null,
        createdBy: kabir._id,
      },
      {
        groupId: trip._id,
        description: 'Roadside Cafe Lunch',
        category: 'food',
        amountPaise: 165000, // ₹1,650.00
        currency: 'INR',
        paidBy: maya._id,
        splitType: 'equal',
        splits: [
          { user: alex._id, amountPaise: 55000 },
          { user: maya._id, amountPaise: 55000 },
          { user: kabir._id, amountPaise: 55000 },
        ],
        incurredAt: daysAgo(5),
        notes: '',
        deletedAt: null,
        createdBy: maya._id,
      },
    ]);

    await ActivityLogModel.create({
      groupId: trip._id,
      actor: alex._id,
      actorName: alex.name,
      action: 'group_created',
      summary: `${alex.name} created "Hill Station Weekend"`,
    });

    console.log(
      'Seeded 4 fictional demo users, 2 groups, 9 expenses, comments, 2 recurring rules, notifications, and settlements.',
    );
  }

  console.log('\nDemo sign-in credentials:');
  console.log('  Email:    alex@spliteasy.demo');
  console.log(`  Password: ${DEMO_PASSWORD}\n`);

  await disconnectDatabase();
}

seed().catch(async (error) => {
  console.error('Seed failed:', error instanceof Error ? error.message : error);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
