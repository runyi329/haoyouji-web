/**
 * 修复旺咔店铺账户提现被误记为 USDT 的历史数据。
 *
 * 背景：店铺账户资产是 CNY，提现 45 元时旧代码调用 addUserBalance，
 * 把 45 写进了 users.balance（USDT），而不是 users.cny_balance 对应的 CNY 钱包。
 *
 * 处理原则：保留原始记录作为审计痕迹，新增一笔 USDT 冲回和一笔 CNY 入账，
 * 同时修正提现记录的 wallet_balance_after。脚本默认只读，传入 --apply 才提交。
 *
 * 用法：
 *   node scripts/repair-wangka-store-withdrawal-cny.mjs
 *   node scripts/repair-wangka-store-withdrawal-cny.mjs --apply
 */
import mysql from 'mysql2/promise';

const DB_URL = process.env.ORIGINAL_DATABASE_URL
  ?? process.env.DATABASE_URL
  ?? 'mysql://root:Miao%4020190603@124.223.54.69:3306/crm_db';

const APPLY = process.argv.includes('--apply');
const USER_ID = 4958143;
const WITHDRAWAL_ID = 1;
const AMOUNT = 45;
const EXPECTED_CNY_TOTAL = 3995;

const conn = await mysql.createConnection(DB_URL);

function money(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(8) : String(value);
}

try {
  await conn.beginTransaction();

  const [userRows] = await conn.execute(
    `SELECT id, name, username, balance, balance_usdt, cny_balance, balance_cny
       FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
    [USER_ID],
  );
  const user = userRows[0];
  if (!user) throw new Error(`用户 ${USER_ID} 不存在`);

  const [withdrawalRows] = await conn.execute(
    `SELECT id, store_id, recipient_user_id, asset_code, amount, wallet_balance_after, status
       FROM commerce_store_account_withdrawals WHERE id = ? LIMIT 1 FOR UPDATE`,
    [WITHDRAWAL_ID],
  );
  const withdrawal = withdrawalRows[0];
  if (!withdrawal) throw new Error(`店铺提现 ${WITHDRAWAL_ID} 不存在`);

  const [originalManualRows] = await conn.execute(
    `SELECT id, ledger_id, amount, note FROM af_manual_balances WHERE id = 2094 LIMIT 1 FOR UPDATE`,
  );
  const originalManual = originalManualRows[0];
  if (!originalManual) throw new Error('原始 USDT 误记流水 #2094 不存在');

  const [originalHistoryRows] = await conn.execute(
    `SELECT id, amount, currency, description FROM balance_history WHERE id = 1047 LIMIT 1 FOR UPDATE`,
  );
  const originalHistory = originalHistoryRows[0];
  if (!originalHistory) throw new Error('原始 USDT 误记 balance_history #1047 不存在');

  const [cnyManualRows] = await conn.execute(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM af_manual_balances
      WHERE user_id = ? AND note LIKE '[CNY]%'`,
    [USER_ID],
  );
  const cnyManualTotal = Number(cnyManualRows[0]?.total || 0);
  const currentCnyTotal = Number(user.cny_balance || 0) + cnyManualTotal;
  const currentUsdtTotal = Number(user.balance || 0);

  const [correctionRows] = await conn.execute(
    `SELECT id FROM af_manual_balances
      WHERE user_id = ? AND note LIKE '[CNY]店铺账户提现：旺咔宠物 #1（币种更正%' LIMIT 1`,
    [USER_ID],
  );
  const alreadyCorrected = correctionRows.length > 0
    || Math.abs(Number(withdrawal.wallet_balance_after || 0) - EXPECTED_CNY_TOTAL) < 0.001;

  console.log('[修复前]');
  console.log(`  用户 ${user.name}(${user.username}) USDT=${money(user.balance)} CNY=${money(currentCnyTotal)}`);
  console.log(`  提现 #${withdrawal.id} 金额=${money(withdrawal.amount)} ${withdrawal.asset_code} 快照=${money(withdrawal.wallet_balance_after)}`);
  console.log(`  原始误记 USDT 流水 #${originalManual.id}: ${money(originalManual.amount)} ${originalManual.note}`);
  console.log(`  原始误记 balance_history #${originalHistory.id}: ${money(originalHistory.amount)} ${originalHistory.currency}`);
  console.log(`  是否已修复: ${alreadyCorrected ? '是' : '否'}`);

  if (alreadyCorrected) {
    await conn.rollback();
    console.log('[跳过] 该笔提现已经修复，未做任何写入。');
    process.exit(0);
  }

  if (Number(withdrawal.recipient_user_id) !== USER_ID) {
    throw new Error(`提现收款人与预期不一致：${withdrawal.recipient_user_id}`);
  }
  if (Number(withdrawal.amount) !== AMOUNT || withdrawal.asset_code !== 'CNY') {
    throw new Error('提现金额或币种与预期不一致');
  }
  if (Math.abs(Number(user.balance || 0) - AMOUNT) > 0.0001) {
    throw new Error(`用户 USDT 余额不是预期的 ${AMOUNT}，实际 ${money(user.balance)}，请先人工核对`);
  }
  if (!String(originalManual.note || '').includes('[BALANCE_BASE][佣金]')) {
    throw new Error('原始误记流水不是佣金入账，请先人工核对');
  }
  if (Math.abs(Number(originalHistory.amount || 0) - AMOUNT) > 0.0001
    || String(originalHistory.currency || '').toUpperCase() !== 'USDT') {
    throw new Error('原始 balance_history 不是预期的 45 USDT，请先人工核对');
  }

  const correctionNote = '[CNY]店铺账户提现：旺咔宠物 #1（币种更正，原误记 USDT）';
  const reversalDescription = '店铺账户提现币种更正：扣回误记 USDT 45（提现#1）';

  if (APPLY) {
    const [balanceUpdate] = await conn.execute(
      `UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?`,
      [AMOUNT, USER_ID, AMOUNT],
    );
    if (Number(balanceUpdate.affectedRows) !== 1) {
      throw new Error('扣回误记 USDT 失败，用户余额可能已发生变化');
    }

    await conn.execute(
      `INSERT INTO balance_history (user_id, amount, type, related_id, balance, description, currency)
       VALUES (?, ?, 'refund', ?, 0, ?, 'USDT')`,
      [USER_ID, -AMOUNT, WITHDRAWAL_ID, reversalDescription],
    );
    await conn.execute(
      `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at)
       VALUES (52, ?, ?, ?, NOW(), NOW())`,
      [USER_ID, AMOUNT, correctionNote],
    );
    await conn.execute(
      `UPDATE af_manual_balances
          SET note = CONCAT(note, '（币种误记，已更正为 CNY）')
        WHERE id = 2094 AND note NOT LIKE '%币种误记，已更正为 CNY%'`,
    );
    await conn.execute(
      `UPDATE balance_history
          SET description = CONCAT(description, '（币种误记，已更正为 CNY）')
        WHERE id = 1047 AND description NOT LIKE '%币种误记，已更正为 CNY%'`,
    );
    await conn.execute(
      `UPDATE commerce_store_account_withdrawals SET wallet_balance_after = ? WHERE id = ?`,
      [EXPECTED_CNY_TOTAL, WITHDRAWAL_ID],
    );

    await conn.commit();
    console.log('[已提交] 修复完成。');
  } else {
    await conn.rollback();
    console.log('[预演] 未写入。确认无误后加 --apply 执行。');
  }

  const [afterUserRows] = await conn.execute(
    `SELECT balance, cny_balance FROM users WHERE id = ? LIMIT 1`,
    [USER_ID],
  );
  const [afterCnyRows] = await conn.execute(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM af_manual_balances
      WHERE user_id = ? AND note LIKE '[CNY]%'`,
    [USER_ID],
  );
  const [afterWithdrawalRows] = await conn.execute(
    `SELECT wallet_balance_after FROM commerce_store_account_withdrawals WHERE id = ? LIMIT 1`,
    [WITHDRAWAL_ID],
  );
  const afterUser = afterUserRows[0];
  const afterCnyTotal = Number(afterUser?.cny_balance || 0) + Number(afterCnyRows[0]?.total || 0);
  console.log('[修复后]');
  console.log(`  USDT=${money(afterUser?.balance)} CNY=${money(afterCnyTotal)}`);
  console.log(`  提现 #${WITHDRAWAL_ID} 快照=${money(afterWithdrawalRows[0]?.wallet_balance_after)}`);
} catch (error) {
  try { await conn.rollback(); } catch {}
  console.error('[失败]', error?.message || error);
  process.exitCode = 1;
} finally {
  await conn.end();
}
