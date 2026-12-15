import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { getCurrentUser, fetchUserAttributes } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/api';
import { useTranslation } from 'react-i18next';
import {
  createBenefitContributions2,
  createNonLoans,
  deleteBenefitContributions2,
  deleteNonLoans,
  updateBizna,
  updateCompany,
  updateSMAccount,
} from '../../../src/graphql/mutations';
import {
  getBizna,
  getCompany,
  getSMAccount,
  getSokoAd,
} from '../../../src/graphql/queries';
import { BASE_EXCHANGE_SYMBOL } from '../../../src/utils/exchange';
import {
  calculatePayCashPurchaseTotals,
  parsePayCashItemNumbers,
} from '../../../src/utils/payCashPurchase';
import { useExchange } from '../../../src/contexts/ExchangeContext';
import { useUserCurrencyFormatter } from '../../../src/hooks/useUserCurrencyFormatter';
import { saveBusinessPerformanceEntry } from '../../../src/utils/businessPerformance';
import { useBusinessPerformanceTranslation } from '../BusinessPerformance/translation';
import payCashTranslations from './translation';

type BuyerMode = 'B2B' | 'C2B';
type AccountRecord = Record<string, any>;
type SokoItem = {
  id: string;
  sokokntct: string;
  sokoname: string;
  sokoprice: number;
  itemUnit?: string | null;
  unitQuantity?: number | null;
  itemBrand?: string | null;
  businessType?: string | null;
  bizName?: string | null;
  bizContact?: string | null;
  purchaseType?: string | null;
};

const client = generateClient();
const adminFields = Array.from({ length: 50 }, (_, index) => `Admin${index + 1}`);
const listBuyerBusinessesQuery = `
  query PayCashAdminBusinesses($filter: ModelBiznaFilterInput, $limit: Int, $nextToken: String) {
    listBiznas(filter: $filter, limit: $limit, nextToken: $nextToken) {
      items {
        BusKntct
        busName
        status
        ${adminFields.join('\n')}
      }
      nextToken
    }
  }
`;
const numberValue = (account: AccountRecord, field: string) => Number(account[field] ?? 0);
const stringValue = (account: AccountRecord, field: string) => String(account[field] ?? '');
const formatCHF = (value: number) => `${BASE_EXCHANGE_SYMBOL} ${value.toFixed(2)}`;

const QuickPurchaseForm = () => {
  const { i18n } = useTranslation();
  const language = i18n.language ? i18n.language.split('-')[0] : 'en';
  const t = {
    ...payCashTranslations.en,
    ...(payCashTranslations[language as keyof typeof payCashTranslations] || {}),
  };
  const { nationality } = useExchange();
  const tPerformance = useBusinessPerformanceTranslation();
  const {
    formatAmount: formatUserCurrency,
    isCurrencyAvailable,
    isLoading: isLoadingCurrency,
  } = useUserCurrencyFormatter(nationality);
  const displayAmount = (value: number) => {
    return isCurrencyAvailable ? formatUserCurrency(value) : formatCHF(value);
  };
  const [buyerMode, setBuyerMode] = useState<BuyerMode | null>(null);
  const [buyerBusinessKey, setBuyerBusinessKey] = useState('');
  const [buyerBusiness, setBuyerBusiness] = useState<AccountRecord | null>(null);
  const [buyerBusinesses, setBuyerBusinesses] = useState<AccountRecord[]>([]);
  const [isLoadingBuyerBusinesses, setIsLoadingBuyerBusinesses] = useState(false);
  const [buyerBusinessesLoaded, setBuyerBusinessesLoaded] = useState(false);
  const [buyerBusinessesLoadFailed, setBuyerBusinessesLoadFailed] = useState(false);
  const [sellerBusinessKey, setSellerBusinessKey] = useState('');
  const [itemNumbers, setItemNumbers] = useState(['']);
  const [items, setItems] = useState<SokoItem[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [company, setCompany] = useState<AccountRecord | null>(null);
  const [isLoadingCompany, setIsLoadingCompany] = useState(true);
  const [isLoadingItems, setIsLoadingItems] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  useEffect(() => {
    let active = true;
    const loadCompany = async () => {
      try {
        const response: any = await client.graphql({
          query: getCompany,
          variables: { AdminId: '' },
        });
        const record = response?.data?.getCompany;
        if (!record) throw new Error(t.feeConfigurationMissing);
        if (active) setCompany(record);
      } catch (error) {
        console.error('Could not load Pay Cash fee settings:', error);
        if (active) Alert.alert(t.error, t.feeConfigurationMissing);
      } finally {
        if (active) setIsLoadingCompany(false);
      }
    };

    loadCompany();
    return () => {
      active = false;
    };
  }, []);

  const isBusinessAdmin = (business: AccountRecord, email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    return adminFields.some(field =>
      stringValue(business, field).trim().toLowerCase() === normalizedEmail
    );
  };

  const totals = useMemo(() => {
    if (!company || items.length === 0) return null;
    return calculatePayCashPurchaseTotals(
      items.map(item => ({
        price: Number(item.sokoprice),
        quantity: quantities[item.id] || 1,
      })),
      Number(company.biznaCashSaleFee),
      Number(company.p2BBenCom),
    );
  }, [company, items, quantities]);

  const loadBuyerBusinesses = async () => {
    setIsLoadingBuyerBusinesses(true);
    setBuyerBusinessesLoaded(false);
    setBuyerBusinessesLoadFailed(false);
    setBuyerBusiness(null);
    setBuyerBusinessKey('');
    try {
      const [user, attributes]: any[] = await Promise.all([
        getCurrentUser(),
        fetchUserAttributes(),
      ]);
      const email = String(attributes.email || '').trim();
      if (!user.userId) throw new Error(t.signInAgain);
      if (!email) throw new Error(t.signInAgain);
      const emailVariants = Array.from(new Set([email, email.toLowerCase(), email.toUpperCase()]));

      const businesses: AccountRecord[] = [];
      let nextToken: string | null = null;
      do {
        const response: any = await client.graphql({
          query: listBuyerBusinessesQuery,
          variables: {
            filter: {
              or: adminFields.flatMap(field =>
                emailVariants.map(value => ({ [field]: { eq: value } }))
              ),
            },
            limit: 1000,
            nextToken,
          },
        });
        const result = response?.data?.listBiznas;
        if (!result) throw new Error(t.businessListLoadFailed);
        const page = Array.isArray(result.items) ? result.items : [];
        businesses.push(...page.filter((business: AccountRecord) => isBusinessAdmin(business, email)));
        nextToken = result.nextToken || null;
      } while (nextToken);

      const uniqueBusinessesByKey = new Map<string, AccountRecord>();
      businesses.forEach(business => {
        uniqueBusinessesByKey.set(String(business.BusKntct), business);
      });
      const uniqueBusinesses = Array.from(uniqueBusinessesByKey.values()).sort(
        (left, right) => stringValue(left, 'busName').localeCompare(stringValue(right, 'busName')),
      );
      setBuyerBusinesses(uniqueBusinesses);
      setBuyerBusinessesLoaded(true);
    } catch (error) {
      console.error('Could not load businesses administered by the signed-in user:', error);
      setBuyerBusinesses([]);
      setBuyerBusinessesLoaded(true);
      setBuyerBusinessesLoadFailed(true);
      Alert.alert(t.error, error instanceof Error ? error.message : t.genericError);
    } finally {
      setIsLoadingBuyerBusinesses(false);
    }
  };

  const selectBuyerMode = (nextMode: BuyerMode) => {
    const explanation = nextMode === 'B2B'
      ? t.businessBuyerExplanation
      : t.individualBuyerExplanation;
    Alert.alert(t.confirmBuyerType, explanation, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.continue,
        onPress: () => {
          setBuyerMode(nextMode);
          setBuyerBusiness(null);
          setBuyerBusinessKey('');
          setPassword('');
          setIsPasswordVisible(false);
          setItemNumbers(['']);
          setItems([]);
          setQuantities({});
          setBuyerBusinesses([]);
          setBuyerBusinessesLoaded(false);
          setBuyerBusinessesLoadFailed(false);
          if (nextMode === 'B2B') void loadBuyerBusinesses();
        },
      },
    ]);
  };

  const updateItemNumber = (index: number, value: string) => {
    setItemNumbers(current => current.map((number, currentIndex) =>
      currentIndex === index ? value : number
    ));
    setItems([]);
    setQuantities({});
  };

  const addAnotherItemNumber = () => {
    setItemNumbers(current => [...current, '']);
    setItems([]);
    setQuantities({});
  };

  const purchaseItems = async () => {
    if (isLoadingCurrency) {
      Alert.alert(t.error, t.loadingCurrency);
      return;
    }
    const sellerKey = sellerBusinessKey.trim();
    if (!buyerMode) {
      Alert.alert(t.error, t.chooseBuyerAndItems);
      return;
    }
    if (!sellerKey) {
      Alert.alert(t.error, t.enterSellerAndItemNumbers);
      return;
    }
    if (buyerMode === 'B2B' && !buyerBusiness) {
      Alert.alert(t.error, t.verifyBuyerFirst);
      return;
    }
    if (buyerMode === 'B2B' && buyerBusiness?.BusKntct === sellerKey) {
      Alert.alert(t.error, t.cannotBuyFromSelf);
      return;
    }

    const numbers: number[] = [];
    let hasInvalidNumber = false;
    itemNumbers.forEach(value => {
      const rawNumber = value.trim();
      if (!rawNumber) return;
      const parsed = /^\d+$/.test(rawNumber) ? parsePayCashItemNumbers(rawNumber) : null;
      if (!parsed || parsed.length !== 1) {
        hasInvalidNumber = true;
      } else {
        numbers.push(parsed[0]);
      }
    });
    if (hasInvalidNumber) {
      Alert.alert(t.error, t.invalidItemNumber);
      return;
    }
    if (numbers.length === 0) {
      Alert.alert(t.error, t.enterItemNumber);
      return;
    }
    const uniqueNumbers = Array.from(new Set(numbers));

    setIsLoadingItems(true);
    try {
      const sellerResponse: any = await client.graphql({
        query: getBizna,
        variables: { BusKntct: sellerKey },
      });
      const seller = sellerResponse?.data?.getBizna;
      if (!seller) throw new Error(t.sellerNotFound);

      const fetchedItems: SokoItem[] = [];
      const availableNumbers: number[] = [];
      const unavailableIds: string[] = [];
      for (const number of uniqueNumbers) {
        const id = `${number}-${sellerKey}`;
        const response: any = await client.graphql({
          query: getSokoAd,
          variables: { id },
        });
        const item = response?.data?.getSokoAd;
        if (!item) {
          unavailableIds.push(id);
          continue;
        }
        if (String(item.sokokntct || '').trim() !== sellerKey) {
          unavailableIds.push(id);
          continue;
        }
        if (item.purchaseType !== 'PayFull') {
          unavailableIds.push(id);
          continue;
        }
        const price = Number(item.sokoprice);
        if (!Number.isFinite(price) || price <= 0) {
          unavailableIds.push(id);
          continue;
        }
        fetchedItems.push({
          ...item,
          id: String(item.id),
          sokokntct: sellerKey,
          sokoprice: price,
          bizName: item.bizName || seller.busName,
          bizContact: item.bizContact || seller.bizContact || seller.BusKntct,
        });
        availableNumbers.push(number);
      }

      if (fetchedItems.length === 0) {
        Alert.alert(
          t.itemsUnavailable,
          `${t.itemsUnavailableExplanation}\n${unavailableIds.join('\n')}`,
          [{ text: t.reenterItemNumbers, style: 'cancel' }],
        );
        return;
      }

      const stageFoundItems = () => {
        setItems(fetchedItems);
        setQuantities(fetchedItems.reduce<Record<string, number>>((result, item) => {
          result[item.id] = 1;
          return result;
        }, {}));
        setItemNumbers(availableNumbers.map(String));
      };

      if (unavailableIds.length > 0) {
        Alert.alert(
          t.itemsUnavailable,
          `${t.itemsUnavailableExplanation}\n${unavailableIds.join('\n')}`,
          [
            { text: t.reenterItemNumbers, style: 'cancel' },
            { text: t.proceedWithFoundItems, onPress: stageFoundItems },
          ],
        );
      } else {
        stageFoundItems();
      }
    } catch (error) {
      console.error('Could not look up Pay Cash items:', error);
      Alert.alert(t.error, error instanceof Error ? error.message : t.genericError);
    } finally {
      setIsLoadingItems(false);
    }
  };

  const updateQuantity = (itemId: string, delta: number) => {
    setQuantities(current => ({
      ...current,
      [itemId]: Math.max(1, (current[itemId] || 1) + delta),
    }));
  };

  const removeItem = (itemId: string) => {
    setItems(current => current.filter(item => item.id !== itemId));
    setQuantities(current => {
      const next = { ...current };
      delete next[itemId];
      return next;
    });
  };

  const recordPayCashAnalytics = async (
    purchaseItems: SokoItem[],
    purchaseQuantities: Record<string, number>,
    seller: AccountRecord,
    buyer: AccountRecord,
    buyerType: BuyerMode,
    feeRate: number,
  ) => {
    if (!seller.owner) throw new Error('Seller analytics owner is unavailable.');
    if (buyerType === 'B2B' && !buyer.owner) {
      throw new Error('Business buyer analytics owner is unavailable.');
    }

    const occurredAt = new Date().toISOString();
    for (const item of purchaseItems) {
      const quantity = purchaseQuantities[item.id] || 1;
      const amount = Number(item.sokoprice) * quantity;
      const fee = amount * feeRate;
      const commonRecord = {
        amountKes: amount,
        occurredAt,
        source: 'NISENTI',
        sourceReference: `${item.id}:${occurredAt}`,
        itemName: item.sokoname,
        category: item.businessType || stringValue(seller, 'businessType'),
        quantity,
        fulfillmentType: 'PICKUP',
      };

      const sellerRecord = await saveBusinessPerformanceEntry({
        ...commonRecord,
        ownerSub: String(seller.owner),
        businessAccount: String(seller.BusKntct),
        recordType: 'REVENUE',
      });
      if (__DEV__) {
        console.info('[PayCash] IntelliSoko seller revenue recorded', {
          recordId: sellerRecord.id,
          sourceReference: commonRecord.sourceReference,
        });
      }

      if (buyerType === 'B2B') {
        const buyerRecord = await saveBusinessPerformanceEntry({
          ...commonRecord,
          ownerSub: String(buyer.owner),
          businessAccount: String(buyer.BusKntct),
          recordType: 'EXPENSE',
          feesKes: fee,
        });
        if (__DEV__) {
          console.info('[PayCash] IntelliSoko business buyer expense recorded', {
            recordId: buyerRecord.id,
            sourceReference: commonRecord.sourceReference,
          });
        }
      }
    }
  };

  const payForItems = async () => {
    if (isLoadingCurrency) {
      Alert.alert(t.error, t.loadingCurrency);
      return;
    }
    if (!buyerMode || items.length === 0) {
      Alert.alert(t.error, t.chooseBuyerAndItems);
      return;
    }
    if (buyerMode === 'B2B' && (!buyerBusiness || buyerBusiness.BusKntct !== buyerBusinessKey.trim())) {
      Alert.alert(t.error, t.verifyBuyerFirst);
      return;
    }
    if (buyerMode === 'C2B' && !password.trim()) {
      Alert.alert(t.error, t.enterPassword);
      return;
    }

    setIsPaying(true);
    const rollbackActions: Array<() => Promise<void>> = [];
    try {
      const [user, attributes, companyResponse]: any[] = await Promise.all([
        getCurrentUser(),
        fetchUserAttributes(),
        client.graphql({ query: getCompany, variables: { AdminId: '' } }),
      ]);
      const buyerEmail = String(attributes.email || '').trim().toLowerCase();
      if (!buyerEmail || !user.userId) throw new Error(t.signInAgain);
      const currentCompany = companyResponse?.data?.getCompany;
      if (!currentCompany) throw new Error(t.feeConfigurationMissing);

      const sellerKey = sellerBusinessKey.trim();
      const sellerResponse: any = await client.graphql({
        query: getBizna,
        variables: { BusKntct: sellerKey },
      });
      const seller = sellerResponse?.data?.getBizna as AccountRecord | undefined;
      if (!seller) throw new Error(t.sellerNotFound);
      if (seller.status === 'AccountInactive') throw new Error(t.sellerInactive);

      let buyer: AccountRecord | undefined;
      let buyerKey: string;
      let buyerName: string;
      let buyerPhone: string;
      if (buyerMode === 'B2B') {
        const buyerResponse: any = await client.graphql({
          query: getBizna,
          variables: { BusKntct: buyerBusinessKey.trim() },
        });
        buyer = buyerResponse?.data?.getBizna as AccountRecord | undefined;
        if (!buyer) throw new Error(t.businessNotFound);
        if (!isBusinessAdmin(buyer, buyerEmail)) throw new Error(t.businessAdminRequired);
        if (buyer.status === 'AccountInactive') throw new Error(t.buyerInactive);
        if (buyer.objectionStatus === 'Objected') throw new Error(t.businessBlocked);
        if (buyer.BusKntct === seller.BusKntct) throw new Error(t.cannotBuyFromSelf);
        buyerKey = String(buyer.BusKntct);
        buyerName = stringValue(buyer, 'busName');
        buyerPhone = stringValue(buyer, 'bizContact') || buyerKey;
      } else {
        const buyerResponse: any = await client.graphql({
          query: getSMAccount,
          variables: { awsemail: buyerEmail },
        });
        buyer = buyerResponse?.data?.getSMAccount as AccountRecord | undefined;
        if (!buyer || buyer.pw !== password) throw new Error(t.authenticationFailed);
        if (buyer.acStatus === 'AccountInactive') throw new Error(t.buyerInactive);
        buyerKey = buyerEmail;
        buyerName = stringValue(buyer, 'name') || buyerEmail;
        buyerPhone = stringValue(buyer, 'phonecontact') || buyerEmail;
      }

      if (items.some(item => item.sokokntct !== String(seller.BusKntct))) {
        throw new Error(t.itemSellerMismatch.replace('{id}', items[0].id));
      }
      const purchaseTotals = calculatePayCashPurchaseTotals(
        items.map(item => ({
          price: Number(item.sokoprice),
          quantity: quantities[item.id] || 1,
        })),
        Number(currentCompany.biznaCashSaleFee),
        Number(currentCompany.p2BBenCom),
      );
      if (!purchaseTotals) throw new Error(t.invalidFeeConfiguration);

      const buyerBalanceField = buyerMode === 'B2B' ? 'earningsBal' : 'balance';
      const buyerBalance = numberValue(buyer, buyerBalanceField);
      const buyerNetEarnings = buyerMode === 'B2B' ? numberValue(buyer, 'netEarnings') : buyerBalance;
      if (
        !Number.isFinite(buyerBalance) ||
        buyerBalance < purchaseTotals.amountDue ||
        !Number.isFinite(buyerNetEarnings) ||
        buyerNetEarnings < purchaseTotals.amountDue
      ) {
        throw new Error(t.insufficientFunds);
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
        if (!response?.data?.[mutationName]) {
          throw new Error(t.accountChanged);
        }
        rollbackActions.push(async () => {
          const rollbackResponse: any = await client.graphql({
            query,
            variables: {
              input: rollbackInput,
              condition: { [conditionField]: { eq: rollbackConditionValue } },
            },
          });
          if (!rollbackResponse?.data?.[mutationName]) {
            throw new Error(t.rollbackFailed);
          }
        });
      };

      const buyerBenefits = numberValue(buyer, 'benefitsAmount');
      const nextBuyerBenefits = buyerBenefits + purchaseTotals.benefitPerParty;
      if (buyerMode === 'B2B') {
        const oldNetEarnings = numberValue(buyer, 'netEarnings');
        const oldEarningsBal = numberValue(buyer, 'earningsBal');
        const nextNetEarnings = oldNetEarnings - purchaseTotals.amountDue;
        const nextEarningsBal = oldEarningsBal - purchaseTotals.amountDue;
        await applyUpdate(
          updateBizna,
          'updateBizna',
          {
            BusKntct: buyerKey,
            netEarnings: nextNetEarnings,
            earningsBal: nextEarningsBal,
            benefitsAmount: nextBuyerBenefits,
          },
          'netEarnings',
          oldNetEarnings,
          {
            BusKntct: buyerKey,
            netEarnings: oldNetEarnings,
            earningsBal: oldEarningsBal,
            benefitsAmount: buyerBenefits,
          },
          nextNetEarnings,
        );
      } else {
        const oldBalance = numberValue(buyer, 'balance');
        const oldTtlSent = numberValue(buyer, 'ttlNonLonsSentSM');
        const nextBalance = oldBalance - purchaseTotals.amountDue;
        await applyUpdate(
          updateSMAccount,
          'updateSMAccount',
          {
            awsemail: buyerKey,
            balance: nextBalance,
            benefitsAmount: nextBuyerBenefits,
            ttlNonLonsSentSM: oldTtlSent + purchaseTotals.itemSubtotal,
          },
          'balance',
          oldBalance,
          {
            awsemail: buyerKey,
            balance: oldBalance,
            benefitsAmount: buyerBenefits,
            ttlNonLonsSentSM: oldTtlSent,
          },
          nextBalance,
        );
      }

      const sellerNetEarnings = numberValue(seller, 'netEarnings');
      const sellerEarningsBal = numberValue(seller, 'earningsBal');
      const sellerBenefits = numberValue(seller, 'benefitsAmount');
      const nextSellerNetEarnings = sellerNetEarnings + purchaseTotals.itemSubtotal;
      await applyUpdate(
        updateBizna,
        'updateBizna',
        {
          BusKntct: sellerKey,
          netEarnings: nextSellerNetEarnings,
          earningsBal: sellerEarningsBal + purchaseTotals.itemSubtotal,
          benefitsAmount: sellerBenefits + purchaseTotals.benefitPerParty,
        },
        'netEarnings',
        sellerNetEarnings,
        {
          BusKntct: sellerKey,
          netEarnings: sellerNetEarnings,
          earningsBal: sellerEarningsBal,
          benefitsAmount: sellerBenefits,
        },
        nextSellerNetEarnings,
      );

      const oldCompanyEarningBal = numberValue(currentCompany, 'companyEarningBal');
      const oldCompanyEarning = numberValue(currentCompany, 'companyEarning');
      const oldCompanyReceived = numberValue(currentCompany, 'ttlNonLonssRecSM');
      const oldCompanySent = numberValue(currentCompany, 'ttlNonLonssSentSM');
      const nextCompanyEarningBal = oldCompanyEarningBal + purchaseTotals.companyFee;
      await applyUpdate(
        updateCompany,
        'updateCompany',
        {
          AdminId: '',
          companyEarningBal: nextCompanyEarningBal,
          companyEarning: oldCompanyEarning + purchaseTotals.companyFee,
          ttlNonLonssRecSM: oldCompanyReceived + purchaseTotals.itemSubtotal,
          ttlNonLonssSentSM: oldCompanySent + purchaseTotals.itemSubtotal,
        },
        'companyEarningBal',
        oldCompanyEarningBal,
        {
          AdminId: '',
          companyEarningBal: oldCompanyEarningBal,
          companyEarning: oldCompanyEarning,
          ttlNonLonssRecSM: oldCompanyReceived,
          ttlNonLonssSentSM: oldCompanySent,
        },
        nextCompanyEarningBal,
      );

      const saleDescription = items.map(item => {
        const quantity = quantities[item.id] || 1;
        return `${quantity} ${item.itemUnit || ''} ${item.sokoname} @ ${formatCHF(Number(item.sokoprice))}`;
      }).join('\n');
      const saleResponse: any = await client.graphql({
        query: createNonLoans,
        variables: {
          input: {
            recPhn: sellerKey,
            senderPhn: buyerKey,
            amount: purchaseTotals.itemSubtotal,
            description: saleDescription,
            RecName: stringValue(seller, 'busName'),
            SenderName: buyerName,
            status: 'cashSales',
            owner: user.userId,
            fees: purchaseTotals.fee,
          },
        },
      });
      const saleId = String(saleResponse?.data?.createNonLoans?.id || '');
      if (!saleId) throw new Error(t.saleRecordFailed);
      rollbackActions.push(async () => {
        const response: any = await client.graphql({
          query: deleteNonLoans,
          variables: { input: { id: saleId } },
        });
        if (!response?.data?.deleteNonLoans) throw new Error(t.rollbackFailed);
      });

      const contributionResponse: any = await client.graphql({
        query: createBenefitContributions2,
        variables: {
          input: {
            benefitsID: saleId,
            benefactorAc: sellerKey,
            benefactorPhone: stringValue(seller, 'bizContact') || sellerKey,
            beneficiaryAc: buyerKey,
            beneficiaryPhone: buyerPhone,
            creatorEmail: buyerEmail,
            prodName: items.map(item => item.sokoname).join(', '),
            creatorName: buyerName,
            owner: user.userId,
            prodCost: 0,
            benefitsAmount: purchaseTotals.benefitPerParty,
            beneficiaryType: buyerMode === 'B2B' ? 'Biz' : 'Pal',
            prodDesc: saleDescription,
            benefitStatus: 'Active',
            amount: purchaseTotals.benefitPerParty,
          },
        },
      });
      const contributionId = String(
        contributionResponse?.data?.createBenefitContributions2?.id || '',
      );
      if (!contributionId) throw new Error(t.benefitRecordFailed);
      rollbackActions.push(async () => {
        const response: any = await client.graphql({
          query: deleteBenefitContributions2,
          variables: { input: { id: contributionId } },
        });
        if (!response?.data?.deleteBenefitContributions2) throw new Error(t.rollbackFailed);
      });

      rollbackActions.length = 0;
      let analyticsRecorded = true;
      try {
        await recordPayCashAnalytics(
          items,
          quantities,
          seller,
          buyer,
          buyerMode,
          Number(currentCompany.biznaCashSaleFee),
        );
      } catch (analyticsError) {
        analyticsRecorded = false;
        console.error('Purchase completed, but IntelliSoko analytics capture failed:', analyticsError);
      }
      setItems([]);
      setQuantities({});
      setPassword('');
      setIsPasswordVisible(false);
      Alert.alert(
        t.purchaseComplete,
        [
          `${t.itemSubtotal}: ${displayAmount(purchaseTotals.itemSubtotal)}`,
          `${t.purchaseFee}: ${displayAmount(purchaseTotals.fee)}`,
          `${t.buyerBenefit}: ${displayAmount(purchaseTotals.benefitPerParty)}`,
          `${t.sellerProceeds}: ${displayAmount(purchaseTotals.itemSubtotal)}`,
          `${t.sellerBenefit}: ${displayAmount(purchaseTotals.benefitPerParty)}`,
          `${t.amountDue}: ${displayAmount(purchaseTotals.amountDue)}`,
          !analyticsRecorded ? tPerformance('analyticsCaptureFailed') : '',
        ].filter(Boolean).join('\n\n'),
      );
    } catch (error) {
      const rollbackErrors: unknown[] = [];
      for (let index = rollbackActions.length - 1; index >= 0; index -= 1) {
        try {
          await rollbackActions[index]();
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
      }
      console.error('Pay Cash purchase failed:', error);
      if (rollbackErrors.length > 0) {
        console.error('Some Pay Cash updates could not be reversed:', rollbackErrors);
        Alert.alert(t.error, t.rollbackFailed);
      } else {
        Alert.alert(t.error, error instanceof Error ? error.message : t.genericError);
      }
    } finally {
      setIsPaying(false);
    }
  };

  const inputStyle = {
    borderWidth: 1,
    borderColor: '#cbd5df',
    borderRadius: 8,
    padding: 11,
    marginTop: 6,
    marginBottom: 10,
    color: '#183247',
  } as const;
  const buttonStyle = {
    backgroundColor: '#385466',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center' as const,
  };
  const selectedModeStyle = {
    backgroundColor: '#e58d29',
    padding: 11,
    borderRadius: 8,
    flex: 1,
    alignItems: 'center' as const,
  };

  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 16 }}>
      <Text style={{ fontWeight: '700', marginBottom: 7 }}>{t.buyerType}</Text>
      {isLoadingCurrency ? (
        <Text style={{ color: '#526575', marginBottom: 8 }}>{t.loadingCurrency}</Text>
      ) : !isCurrencyAvailable ? (
        <Text style={{ color: '#b42318', marginBottom: 8 }}>{t.currencyUnavailable}</Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {([
          ['B2B', t.buyAsBusiness],
          ['C2B', t.buyAsIndividual],
        ] as const).map(([value, label]) => (
          <Pressable
            key={value}
            onPress={() => selectBuyerMode(value)}
            disabled={isPaying}
            style={[
              selectedModeStyle,
              { backgroundColor: buyerMode === value ? '#2a7be4' : '#e8edf2' },
            ]}
          >
            <Text style={{ color: buyerMode === value ? '#fff' : '#183247', fontWeight: '700' }}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      {buyerMode === 'B2B' && (
        <View style={{ marginBottom: 4 }}>
          <Text style={{ fontWeight: '700', marginBottom: 7 }}>{t.chooseBuyerBusiness}</Text>
          {isLoadingBuyerBusinesses && <ActivityIndicator color="#2a7be4" />}
          {!isLoadingBuyerBusinesses && buyerBusinessesLoaded && buyerBusinessesLoadFailed && (
            <Text style={{ color: '#b42318', marginBottom: 8 }}>{t.businessListLoadFailed}</Text>
          )}
          {!isLoadingBuyerBusinesses && buyerBusinessesLoaded && !buyerBusinessesLoadFailed && buyerBusinesses.length === 0 && (
            <Text style={{ color: '#687987', marginBottom: 8 }}>{t.noAdminBusinesses}</Text>
          )}
          {buyerBusinesses.map(business => {
            const selected = buyerBusiness?.BusKntct === business.BusKntct;
            return (
              <Pressable
                key={String(business.BusKntct)}
                onPress={() => {
                  setBuyerBusiness(business);
                  setBuyerBusinessKey(String(business.BusKntct));
                }}
                disabled={isPaying || isLoadingBuyerBusinesses}
                accessibilityRole="button"
                style={{
                  borderWidth: 1,
                  borderColor: selected ? '#2a7be4' : '#cbd5df',
                  backgroundColor: selected ? '#edf5ff' : '#fff',
                  borderRadius: 8,
                  padding: 11,
                  marginBottom: 7,
                }}
              >
                <Text style={{ color: '#183247', fontWeight: '700' }}>
                  {stringValue(business, 'busName') || String(business.BusKntct)}
                </Text>
                <Text style={{ color: '#687987', marginTop: 2 }}>{String(business.BusKntct)}</Text>
                {business.status === 'AccountInactive' && (
                  <Text style={{ color: '#b42318', marginTop: 4 }}>{t.businessInactive}</Text>
                )}
                {selected && (
                  <Text style={{ color: '#237547', marginTop: 4 }}>{t.selectedBuyerBusiness}</Text>
                )}
              </Pressable>
            );
          })}
          {buyerBusinessesLoaded && (
            <Pressable
              onPress={loadBuyerBusinesses}
              disabled={isLoadingBuyerBusinesses || isPaying}
              style={{ alignSelf: 'flex-start', paddingVertical: 7 }}
            >
              <Text style={{ color: '#2a7be4', fontWeight: '600' }}>{t.refreshBusinesses}</Text>
            </Pressable>
          )}
        </View>
      )}

      <Text style={{ fontWeight: '700', marginTop: 12 }}>{t.sellerBusinessKey}</Text>
      <TextInput
        value={sellerBusinessKey}
        onChangeText={value => {
          setSellerBusinessKey(value);
          setItems([]);
          setQuantities({});
        }}
        editable={!isPaying}
        placeholder={t.businessKeyPlaceholder}
        autoCapitalize="characters"
        style={inputStyle}
      />
      <Text style={{ fontWeight: '700' }}>{t.itemNumbers}</Text>
      {itemNumbers.map((value, index) => (
        <View key={`item-number-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TextInput
            value={value}
            onChangeText={number => updateItemNumber(index, number)}
            editable={!isPaying && !isLoadingItems}
            placeholder={t.itemNumberPlaceholder}
            keyboardType="number-pad"
            autoCapitalize="none"
            style={[inputStyle, { flex: 1 }]}
          />
          {index > 0 && (
            <Pressable
              onPress={() => {
                setItemNumbers(current => current.filter((_, currentIndex) => currentIndex !== index));
                setItems([]);
                setQuantities({});
              }}
              disabled={isPaying || isLoadingItems}
              accessibilityRole="button"
            >
              <Text style={{ color: '#b42318' }}>{t.remove}</Text>
            </Pressable>
          )}
        </View>
      ))}
      <Pressable
        onPress={addAnotherItemNumber}
        disabled={isLoadingItems || isPaying}
        style={[buttonStyle, { backgroundColor: '#2a7be4', opacity: isLoadingItems || isPaying ? 0.6 : 1 }]}
      >
        <Text style={{ color: '#fff', fontWeight: '700' }}>{t.addAnotherItemNumber}</Text>
      </Pressable>
      <Pressable
        onPress={purchaseItems}
        disabled={isLoadingItems || isLoadingCompany || isPaying || isLoadingCurrency}
        style={[
          buttonStyle,
          { marginTop: 12 },
          { opacity: isLoadingItems || isLoadingCompany || isPaying || isLoadingCurrency ? 0.6 : 1 },
        ]}
      >
        {isLoadingItems
          ? <ActivityIndicator color="#fff" />
          : <Text style={{ color: '#fff', fontWeight: '700' }}>{t.purchaseItems}</Text>}
      </Pressable>

      {items.length > 0 && (
        <View style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: '#e5e9ed', paddingTop: 12 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: '#183247', marginBottom: 8 }}>
            {t.selectedItems} ({items.length})
          </Text>
          {items.map(item => (
            <View key={item.id} style={{ borderBottomWidth: 1, borderBottomColor: '#e5e9ed', paddingVertical: 9 }}>
              <Text style={{ fontWeight: '700', color: '#183247' }}>{item.sokoname}</Text>
              <Text style={{ color: '#687987', marginVertical: 3 }}>{item.id} · {item.bizName}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text>{displayAmount(Number(item.sokoprice))} × {quantities[item.id] || 1}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                  <Pressable onPress={() => updateQuantity(item.id, -1)} disabled={isPaying} accessibilityRole="button">
                    <Text style={{ fontSize: 20 }}>−</Text>
                  </Pressable>
                  <Pressable onPress={() => updateQuantity(item.id, 1)} disabled={isPaying} accessibilityRole="button">
                    <Text style={{ fontSize: 20 }}>+</Text>
                  </Pressable>
                  <Pressable onPress={() => removeItem(item.id)} disabled={isPaying} accessibilityRole="button">
                    <Text style={{ color: '#b42318' }}>{t.remove}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ))}
          <Pressable onPress={() => { setItems([]); setQuantities({}); }} disabled={isPaying} style={{ marginTop: 9 }}>
            <Text style={{ color: '#b42318', fontWeight: '600' }}>{t.clearItems}</Text>
          </Pressable>

          {totals ? (
            <View style={{ backgroundColor: '#f5f7fa', borderRadius: 8, padding: 11, marginTop: 12 }}>
              <Text>{t.itemSubtotal}: {displayAmount(totals.itemSubtotal)}</Text>
              <Text>{t.purchaseFee}: {displayAmount(totals.fee)}</Text>
              <Text>{t.buyerBenefit}: {displayAmount(totals.benefitPerParty)}</Text>
              <Text>{t.sellerProceeds}: {displayAmount(totals.itemSubtotal)}</Text>
              <Text>{t.sellerBenefit}: {displayAmount(totals.benefitPerParty)}</Text>
              <Text style={{ fontWeight: '700', marginTop: 5 }}>
                {t.amountDue}: {displayAmount(totals.amountDue)}
              </Text>
            </View>
          ) : (
            <Text style={{ color: '#b42318', marginTop: 10 }}>{t.invalidFeeConfiguration}</Text>
          )}

          {buyerMode === 'C2B' && (
            <>
              <Text style={{ fontWeight: '700', marginTop: 12 }}>{t.password}</Text>
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderWidth: 1,
                borderColor: '#cbd5df',
                borderRadius: 8,
                marginTop: 6,
                marginBottom: 10,
              }}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  editable={!isPaying}
                  secureTextEntry={!isPasswordVisible}
                  autoCapitalize="none"
                  style={[inputStyle, { flex: 1, borderWidth: 0, marginTop: 0, marginBottom: 0 }]}
                />
                <Pressable
                  onPress={() => setIsPasswordVisible(visible => !visible)}
                  disabled={isPaying}
                  accessibilityRole="button"
                  accessibilityLabel={isPasswordVisible ? t.hidePassword : t.showPassword}
                  hitSlop={8}
                  style={{ paddingHorizontal: 12, paddingVertical: 8 }}
                >
                  <FontAwesome name={isPasswordVisible ? 'eye-slash' : 'eye'} size={18} color="#385466" />
                </Pressable>
              </View>
            </>
          )}
          <Pressable
            onPress={payForItems}
            disabled={isPaying || !totals || !buyerMode || (buyerMode === 'B2B' && !buyerBusiness) || isLoadingCurrency}
            style={[
              buttonStyle,
              {
                backgroundColor: '#e58d29',
                marginTop: 12,
                opacity: isPaying || !totals || !buyerMode || (buyerMode === 'B2B' && !buyerBusiness) || isLoadingCurrency ? 0.6 : 1,
              },
            ]}
          >
            {isPaying
              ? <ActivityIndicator color="#fff" />
              : <Text style={{ color: '#fff', fontWeight: '700' }}>{t.payCashNow}</Text>}
          </Pressable>
        </View>
      )}
    </View>
  );
};

export default QuickPurchaseForm;
