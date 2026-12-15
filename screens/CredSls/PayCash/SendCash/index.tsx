import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { getCurrentUser, fetchUserAttributes } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/api';
import { useTranslation } from 'react-i18next';
import { convertUserCurrencyToCHF, countryToCurrency } from '../../../../src/utils/exchange';
import { nationalityToCode } from '../../../../src/utils/nationalityToCode';
import { safeNavigateFrom } from '../../../../src/utils/navigationHelper';
import {
  calculateCashTransferFeeSplit,
  createCashTransferBenefitAllocations,
} from '../../../../src/utils/cashTransferAccounting';
import {
  createBenefitContributions2,
  createCashTransfer,
  updateBizna,
  updateCashTransfer,
  updateCompany,
  updateSMAccount,
  deleteBenefitContributions2,
} from '../../../../src/graphql/mutations';
import { getBizna, getCompany, getSMAccount } from '../../../../src/graphql/queries';
import translations from './translation';

type TransferMode = 'B2B' | 'B2C' | 'C2B';
type AccountRecord = Record<string, unknown>;
type TransferPlan = {
  mode: TransferMode;
  actorEmail: string;
  owner: string;
  sender: AccountRecord;
  receiver: AccountRecord;
  senderType: 'Business' | 'Individual';
  receiverType: 'Business' | 'Individual';
  senderKey: string;
  receiverKey: string;
  senderName: string;
  receiverName: string;
  amountCHF: number;
  fee: number;
  totalDebited: number;
  benefitAmount: number;
  benefitPerParty: number;
  companyFee: number;
  currency: string;
  enteredAmount: number;
  description: string;
  company: AccountRecord;
  benefitRate: number;
};

const client = generateClient();
const adminFields = Array.from({ length: 50 }, (_, index) => `Admin${index + 1}`);
const numberValue = (record: AccountRecord, field: string) => Number(record[field] ?? 0);
const stringValue = (record: AccountRecord, field: string) => String(record[field] ?? '');
const rounded = (value: number) => Math.round(value);

const SendCash = () => {
  const navigation = useNavigation();
  const { i18n } = useTranslation();
  const language = i18n.language ? i18n.language.split('-')[0] : 'en';
  const t = { ...translations.en, ...(translations[language as keyof typeof translations] || {}) };
  const [mode, setMode] = useState<TransferMode>('B2B');
  const [senderBusinessKey, setSenderBusinessKey] = useState('');
  const [receiverKey, setReceiverKey] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  const loadAccount = async (kind: 'Business' | 'Individual', key: string) => {
    const response: any = await client.graphql({
      query: kind === 'Business' ? getBizna : getSMAccount,
      variables: kind === 'Business' ? { BusKntct: key } : { awsemail: key },
    });
    const account = kind === 'Business' ? response?.data?.getBizna : response?.data?.getSMAccount;
    if (!account) throw new Error(t.accountMissing);
    return account as AccountRecord;
  };

  const isBusinessAdmin = (business: AccountRecord, email: string) =>
    adminFields.some(field => stringValue(business, field).trim().toLowerCase() === email.toLowerCase());

  const prepareTransfer = async (): Promise<TransferPlan> => {
    const numericAmount = Number(amount.trim());
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !receiverKey.trim()) {
      throw new Error(t.requiredFields);
    }

    const user = await getCurrentUser();
    const attributes = await fetchUserAttributes();
    const actorEmail = String(attributes.email || '').trim().toLowerCase();
    if (!actorEmail || !user.userId) throw new Error(t.notSignedIn);

    const senderType = mode === 'C2B' ? 'Individual' : 'Business';
    const receiverType = mode === 'B2C' ? 'Individual' : 'Business';
    const senderKey = senderType === 'Individual' ? actorEmail : senderBusinessKey.trim();
    if (!senderKey) throw new Error(t.requiredFields);

    const [sender, receiver] = await Promise.all([
      loadAccount(senderType, senderKey),
      loadAccount(receiverType, receiverKey.trim()),
    ]);

    if (senderType === 'Business' && !isBusinessAdmin(sender, actorEmail)) {
      throw new Error(t.adminRequired);
    }
    if (senderType === 'Individual' && stringValue(sender, 'owner') !== user.userId) {
      throw new Error(t.notSignedIn);
    }
    const senderStatus = stringValue(sender, senderType === 'Individual' ? 'acStatus' : 'status');
    const receiverStatus = stringValue(receiver, receiverType === 'Individual' ? 'acStatus' : 'status');
    if (senderStatus === 'AccountInactive') throw new Error(t.senderInactive);
    if (receiverStatus === 'AccountInactive') throw new Error(t.recipientInactive);
    if (senderType === 'Business' && stringValue(sender, 'objectionStatus') === 'Objected') {
      throw new Error(t.businessBlocked);
    }
    if (senderType === receiverType && senderKey.toLowerCase() === receiverKey.trim().toLowerCase()) {
      throw new Error(t.sameAccount);
    }

    const companyResponse: any = await client.graphql({
      query: getCompany,
      variables: { AdminId: '' },
    });
    const company = companyResponse?.data?.getCompany as AccountRecord | undefined;
    if (!company) throw new Error(t.noFeeConfig);

    const senderNationality = stringValue(sender, 'Nationality') || stringValue(sender, 'nationality');
    const countryCode = nationalityToCode(senderNationality);
    if (!countryCode || !countryToCurrency[countryCode]) throw new Error(t.currencyNotSet);
    const currency = countryToCurrency[countryCode];
    const amountCHF = rounded(await convertUserCurrencyToCHF(numericAmount, countryCode));
    if (!Number.isFinite(amountCHF) || amountCHF <= 0) throw new Error(t.requiredFields);

    const feeRate = Number(company.userTransferFee);
    if (!Number.isFinite(feeRate) || feeRate < 0) throw new Error(t.noFeeConfig);
    const fee = rounded(amountCHF * feeRate);
    const totalDebited = amountCHF + fee;
    const senderBalance = numberValue(sender, senderType === 'Business' ? 'netEarnings' : 'balance');
    if (senderBalance < totalDebited) throw new Error(t.insufficientBalance);

    let benefitRate = 0;
    let eligibleBenefits = 0;
    if (mode === 'B2B') {
      benefitRate = Number(company.b2bBenCom ?? 0.3);
      eligibleBenefits = [sender, receiver].filter(account => stringValue(account, 'bizType') !== 'Public').length;
    } else if (mode === 'B2C') {
      benefitRate = Number(company.b2pBenCom ?? 0);
      eligibleBenefits = 2;
    } else {
      benefitRate = Number(company.p2BBenCom ?? 0);
      eligibleBenefits = 2;
    }
    const feeSplit = calculateCashTransferFeeSplit(fee, benefitRate, eligibleBenefits);
    if (!feeSplit) throw new Error(t.invalidFeeConfig);

    return {
      mode,
      actorEmail,
      owner: user.userId,
      sender,
      receiver,
      senderType,
      receiverType,
      senderKey,
      receiverKey: receiverKey.trim(),
      senderName: stringValue(sender, senderType === 'Business' ? 'busName' : 'name'),
      receiverName: stringValue(receiver, receiverType === 'Business' ? 'busName' : 'name'),
      amountCHF,
      fee,
      totalDebited,
      benefitAmount: feeSplit.benefitAmount,
      benefitPerParty: feeSplit.benefitPerParty,
      companyFee: feeSplit.companyFee,
      currency,
      enteredAmount: numericAmount,
      description: description.trim(),
      company,
      benefitRate,
    };
  };

  const executeTransfer = async (plan: TransferPlan) => {
    setIsLoading(true);
    const rollbackActions: Array<() => Promise<void>> = [];
    let transferId = '';
    try {
      const createResponse: any = await client.graphql({
        query: createCashTransfer,
        variables: {
          input: {
            senderAccount: plan.senderKey,
            receiverAccount: plan.receiverKey,
            senderType: plan.senderType,
            receiverType: plan.receiverType,
            senderName: plan.senderName,
            receiverName: plan.receiverName,
            transactionType: plan.mode,
            amount: plan.amountCHF,
            enteredAmount: plan.enteredAmount,
            fee: plan.fee,
            totalDebited: plan.totalDebited,
            benefitAmount: plan.benefitAmount,
            companyFee: plan.companyFee,
            currency: plan.currency,
            description: plan.description || null,
            status: 'Processing',
            owner: plan.owner,
            createdAt: new Date().toISOString(),
          },
        },
      });
      transferId = String(createResponse?.data?.createCashTransfer?.id || '');
      if (!transferId) throw new Error('Failed to create the transfer record.');

      const individualChanges = new Map<string, { account: AccountRecord; patch: AccountRecord }>();
      const businessChanges = new Map<string, { account: AccountRecord; patch: AccountRecord }>();
      const addDelta = (
        target: Map<string, { account: AccountRecord; patch: AccountRecord }>,
        key: string,
        account: AccountRecord,
        field: string,
        delta: number,
      ) => {
        const change = target.get(key) || { account, patch: {} };
        const current = numberValue(account, field);
        change.patch[field] = Number(change.patch[field] ?? current) + delta;
        target.set(key, change);
      };

      if (plan.senderType === 'Individual') {
        addDelta(individualChanges, plan.senderKey, plan.sender, 'balance', -plan.totalDebited);
        addDelta(individualChanges, plan.senderKey, plan.sender, 'ttlNonLonsSentSM', plan.amountCHF);
      } else {
        addDelta(businessChanges, plan.senderKey, plan.sender, 'netEarnings', -plan.totalDebited);
      }

      if (plan.receiverType === 'Individual') {
        addDelta(individualChanges, plan.receiverKey, plan.receiver, 'balance', plan.amountCHF);
      } else {
        addDelta(businessChanges, plan.receiverKey, plan.receiver, 'netEarnings', plan.amountCHF);
        addDelta(businessChanges, plan.receiverKey, plan.receiver, 'earningsBal', plan.amountCHF);
      }

      const benefitPerParty = plan.benefitPerParty;
      const benefitAllocations = createCashTransferBenefitAllocations(
        {
          role: 'sender',
          accountKey: plan.senderKey,
          name: plan.senderName,
          accountType: plan.senderType,
          eligible: plan.mode !== 'B2B' || stringValue(plan.sender, 'bizType') !== 'Public',
        },
        {
          role: 'receiver',
          accountKey: plan.receiverKey,
          name: plan.receiverName,
          accountType: plan.receiverType,
          eligible: plan.mode !== 'B2B' || stringValue(plan.receiver, 'bizType') !== 'Public',
        },
        benefitPerParty,
      );
      for (const allocation of benefitAllocations) {
        const account = allocation.beneficiaryRole === 'sender' ? plan.sender : plan.receiver;
        const accountKey = allocation.beneficiaryRole === 'sender' ? plan.senderKey : plan.receiverKey;
        const changes = allocation.beneficiaryType === 'Biz' ? businessChanges : individualChanges;
        addDelta(changes, accountKey, account, 'benefitsAmount', benefitPerParty);
      }

      const applyUpdate = async (
        query: string,
        mutationName: string,
        input: AccountRecord,
        conditionField: string,
        oldConditionValue: number,
        rollbackInput: AccountRecord,
        rollbackConditionValue: number,
      ) => {
        const response: any = await client.graphql({
          query,
          variables: {
            input,
            condition: { [conditionField]: { eq: oldConditionValue } },
          },
        });
        if (!response?.data?.[mutationName]) throw new Error('Account changed while transferring; retry the transfer.');
        rollbackActions.push(async () => {
          const rollbackResponse: any = await client.graphql({
            query,
            variables: {
              input: rollbackInput,
              condition: { [conditionField]: { eq: rollbackConditionValue } },
            },
          });
          if (!rollbackResponse?.data?.[mutationName]) {
            throw new Error(`Could not reverse ${mutationName} for ${input.awsemail || input.BusKntct || input.AdminId}.`);
          }
        });
      };

      for (const [email, change] of individualChanges) {
        const originalBalance = numberValue(change.account, 'balance');
        const nextValues = change.patch;
        const previousValues: AccountRecord = {};
        Object.keys(nextValues).forEach(field => { previousValues[field] = numberValue(change.account, field); });
        await applyUpdate(
          updateSMAccount,
          'updateSMAccount',
          { awsemail: email, ...nextValues },
          'balance',
          originalBalance,
          { awsemail: email, ...previousValues },
          Number(nextValues.balance),
        );
      }

      for (const [businessKey, change] of businessChanges) {
        const originalBalance = numberValue(change.account, 'netEarnings');
        const nextValues = change.patch;
        const previousValues: AccountRecord = {};
        Object.keys(nextValues).forEach(field => { previousValues[field] = numberValue(change.account, field); });
        await applyUpdate(
          updateBizna,
          'updateBizna',
          { BusKntct: businessKey, ...nextValues },
          'netEarnings',
          originalBalance,
          { BusKntct: businessKey, ...previousValues },
          Number(nextValues.netEarnings),
        );
      }

      const companyOriginal = numberValue(plan.company, 'companyEarningBal');
      const companyPatch = {
        companyEarningBal: companyOriginal + plan.companyFee,
        companyEarning: numberValue(plan.company, 'companyEarning') + plan.companyFee,
        ttlNonLonssSentSM: numberValue(plan.company, 'ttlNonLonssSentSM') + plan.amountCHF,
        ttlNonLonssRecSM: numberValue(plan.company, 'ttlNonLonssRecSM') + plan.amountCHF,
      };
      await applyUpdate(
        updateCompany,
        'updateCompany',
        { AdminId: '', ...companyPatch },
        'companyEarningBal',
        companyOriginal,
        {
          AdminId: '',
          companyEarningBal: numberValue(plan.company, 'companyEarningBal'),
          companyEarning: numberValue(plan.company, 'companyEarning'),
          ttlNonLonssSentSM: numberValue(plan.company, 'ttlNonLonssSentSM'),
          ttlNonLonssRecSM: numberValue(plan.company, 'ttlNonLonssRecSM'),
        },
        companyPatch.companyEarningBal,
      );

      for (const allocation of benefitAllocations) {
        const contributionResponse: any = await client.graphql({
          query: createBenefitContributions2,
          variables: {
            input: {
              benefactorAc: allocation.benefactorAc,
              benefactorPhone: allocation.benefactorPhone,
              beneficiaryAc: allocation.beneficiaryAc,
              beneficiaryPhone: allocation.beneficiaryPhone,
              benefitsID: transferId,
              creatorEmail: plan.actorEmail,
              prodName: 'Cash transfer fee benefit',
              creatorName: plan.actorEmail,
              owner: plan.owner,
              prodCost: 0,
              benefitsAmount: benefitPerParty,
              beneficiaryType: allocation.beneficiaryType,
              prodDesc: `${plan.mode} direct cash transfer`,
              benefitStatus: 'Active',
              amount: benefitPerParty,
            },
          },
        });
        const contributionId = String(contributionResponse?.data?.createBenefitContributions2?.id || '');
        if (!contributionId) throw new Error('Could not record the transfer benefit allocation.');
        rollbackActions.push(async () => {
          const deleteResponse: any = await client.graphql({
            query: deleteBenefitContributions2,
            variables: { input: { id: contributionId } },
          });
          if (!deleteResponse?.data?.deleteBenefitContributions2) {
            throw new Error(`Could not remove benefit record ${contributionId}.`);
          }
        });
      }

      const completeResponse: any = await client.graphql({
        query: updateCashTransfer,
        variables: {
          input: { id: transferId, status: 'Completed' },
          condition: { status: { eq: 'Processing' } },
        },
      });
      if (!completeResponse?.data?.updateCashTransfer) throw new Error('Could not finalize the transfer record.');

      Alert.alert(
        t.successTitle,
        t.successMessage
          .replace('{amount}', String(plan.amountCHF))
          .replace('{fee}', String(plan.fee)),
      );
      setSenderBusinessKey('');
      setReceiverKey('');
      setAmount('');
      setDescription('');
    } catch (error) {
      console.error('Direct cash transfer failed:', error);
      const rollbackErrors: string[] = [];
      for (const rollback of rollbackActions.reverse()) {
        try {
          await rollback();
        } catch (rollbackError) {
          console.error('Direct cash transfer rollback failed:', rollbackError);
          rollbackErrors.push(String(rollbackError));
        }
      }
      if (transferId) {
        try {
          const statusResponse: any = await client.graphql({
            query: updateCashTransfer,
            variables: {
              input: { id: transferId, status: rollbackErrors.length ? 'NeedsReview' : 'Failed' },
              condition: { status: { eq: 'Processing' } },
            },
          });
          if (!statusResponse?.data?.updateCashTransfer) {
            throw new Error('Failed to update transfer status after rollback.');
          }
        } catch (statusError) {
          console.error('Could not update failed cash transfer status:', statusError);
          rollbackErrors.push(String(statusError));
        }
      }
      const message = rollbackErrors.length
        ? t.reviewRequired.replace('{id}', transferId || 'unknown')
        : error instanceof Error ? error.message : t.failed;
      Alert.alert(t.failed, message);
    } finally {
      setIsLoading(false);
    }
  };

  const reviewAndSend = async () => {
    if (isLoading || isConfirming) return;
    setIsLoading(true);
    try {
      const plan = await prepareTransfer();
      setIsConfirming(true);
      Alert.alert(
        t.confirmTitle,
        t.confirmMessage
          .replace('{enteredAmount}', String(plan.enteredAmount))
          .replace('{currency}', plan.currency)
          .replace('{amount}', String(plan.amountCHF))
          .replace('{fee}', String(plan.fee))
          .replace('{total}', String(plan.totalDebited)),
        [
          { text: t.cancel, style: 'cancel', onPress: () => setIsConfirming(false) },
          {
            text: t.confirm,
            onPress: () => {
              setIsConfirming(false);
              void executeTransfer(plan);
            },
          },
        ],
        { cancelable: true, onDismiss: () => setIsConfirming(false) },
      );
    } catch (error) {
      Alert.alert(t.failed, error instanceof Error ? error.message : t.failed);
    } finally {
      setIsLoading(false);
    }
  };

  const openHistory = (direction: 'sent' | 'received') => {
    const accountType = direction === 'sent'
      ? mode === 'C2B' ? 'Individual' : 'Business'
      : mode === 'B2C' ? 'Individual' : 'Business';
    safeNavigateFrom(navigation, 'CashTransferHistory', {
      accountType,
      direction,
    });
  };

  const modeLabel: Record<TransferMode, string> = { B2B: t.b2b, B2C: t.b2c, C2B: t.c2b };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t.title}</Text>
        <Text style={styles.intro}>{t.intro}</Text>
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{t.feeNote}</Text>
        </View>

        <Text style={styles.label}>{t.typePrompt}</Text>
        <View style={styles.modeRow}>
          {(['B2B', 'B2C', 'C2B'] as TransferMode[]).map(option => (
            <Pressable
              key={option}
              onPress={() => setMode(option)}
              style={[styles.modeButton, mode === option && styles.modeButtonSelected]}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === option }}
            >
              <Text style={[styles.modeButtonText, mode === option && styles.modeButtonTextSelected]}>
                {modeLabel[option]}
              </Text>
            </Pressable>
          ))}
        </View>

        {mode !== 'C2B' && (
          <TextInput
            value={senderBusinessKey}
            onChangeText={setSenderBusinessKey}
            placeholder={t.senderBusinessKey}
            autoCapitalize="none"
            style={styles.input}
          />
        )}
        <TextInput
          value={receiverKey}
          onChangeText={setReceiverKey}
          placeholder={mode === 'B2C' ? t.receiverEmail : t.receiverBusinessKey}
          autoCapitalize={mode === 'B2C' ? 'none' : 'characters'}
          style={styles.input}
        />
        <TextInput
          value={amount}
          onChangeText={setAmount}
          placeholder={t.amount}
          keyboardType="decimal-pad"
          style={styles.input}
        />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder={t.description}
          style={[styles.input, styles.descriptionInput]}
          multiline
        />

        <Pressable
          disabled={isLoading || isConfirming}
          onPress={reviewAndSend}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, (isLoading || isConfirming) && styles.disabled]}
        >
          {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{t.send}</Text>}
        </Pressable>

        <Text style={styles.historyHeading}>{t.historyTitle}</Text>
        <View style={styles.historyRow}>
          <Pressable style={styles.secondaryButton} onPress={() => openHistory('sent')}>
            <Text style={styles.secondaryButtonText}>{t.sentHistory}</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={() => openHistory('received')}>
            <Text style={styles.secondaryButtonText}>{t.receivedHistory}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f3f9fb' },
  content: { padding: 20, paddingBottom: 36 },
  title: { color: '#183943', fontSize: 25, fontWeight: '700', marginBottom: 8 },
  intro: { color: '#4d6268', fontSize: 15, lineHeight: 21, marginBottom: 14 },
  notice: { backgroundColor: '#fff5db', borderRadius: 10, padding: 12, marginBottom: 18 },
  noticeText: { color: '#674d0b', fontSize: 13, lineHeight: 19 },
  label: { color: '#287f99', fontSize: 15, fontWeight: '700', marginBottom: 8 },
  modeRow: { gap: 8, marginBottom: 12 },
  modeButton: { backgroundColor: '#fff', borderColor: '#bfd4da', borderRadius: 10, borderWidth: 1, padding: 12 },
  modeButtonSelected: { backgroundColor: '#176a83', borderColor: '#176a83' },
  modeButtonText: { color: '#29434a', fontWeight: '600' },
  modeButtonTextSelected: { color: '#fff' },
  input: { backgroundColor: '#fff', borderColor: '#bfd4da', borderRadius: 10, borderWidth: 1, color: '#152e35', marginBottom: 12, minHeight: 50, paddingHorizontal: 14 },
  descriptionInput: { minHeight: 82, paddingTop: 12, textAlignVertical: 'top' },
  primaryButton: { alignItems: 'center', backgroundColor: '#176a83', borderRadius: 10, justifyContent: 'center', minHeight: 52, marginTop: 4, padding: 12 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.55 },
  historyHeading: { color: '#183943', fontSize: 18, fontWeight: '700', marginTop: 26, marginBottom: 10 },
  historyRow: { flexDirection: 'row', gap: 10 },
  secondaryButton: { alignItems: 'center', backgroundColor: '#eaf7fb', borderColor: '#86cfe2', borderRadius: 10, borderWidth: 1, flex: 1, justifyContent: 'center', minHeight: 48, padding: 8 },
  secondaryButtonText: { color: '#176a83', fontWeight: '700', textAlign: 'center' },
});

export default SendCash;
