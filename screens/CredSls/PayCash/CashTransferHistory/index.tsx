import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import { fetchUserAttributes, getCurrentUser } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/api';
import { useTranslation } from 'react-i18next';
import {
  cashTransfersByReceiverAccount,
  cashTransfersBySenderAccount,
  getBizna,
  getSMAccount,
} from '../../../../src/graphql/queries';
import translations from './translation';

type AccountType = 'Individual' | 'Business';
type Direction = 'sent' | 'received';
type TransactionType = 'ALL' | 'B2B' | 'B2C' | 'C2B';
type AccountRecord = Record<string, unknown>;
type TransferRecord = {
  id: string;
  senderAccount: string;
  receiverAccount: string;
  senderType: AccountType;
  receiverType: AccountType;
  senderName: string;
  receiverName: string;
  transactionType: Exclude<TransactionType, 'ALL'>;
  amount: number;
  enteredAmount: number;
  fee: number;
  totalDebited: number;
  currency: string;
  description?: string | null;
  status: string;
  createdAt: string;
};
type PageQuery = {
  accountKey: string;
  direction: Direction;
  filter: AccountRecord;
};

const client = generateClient();
const adminFields = Array.from({ length: 50 }, (_, index) => `Admin${index + 1}`);

const CashTransferHistory = () => {
  const route = useRoute<any>();
  const routeParams = route.params || {};
  const { i18n } = useTranslation();
  const language = i18n.language ? i18n.language.split('-')[0] : 'en';
  const t = { ...translations.en, ...(translations[language as keyof typeof translations] || {}) };
  const [accountType, setAccountType] = useState<AccountType>(
    routeParams.accountType === 'Business' ? 'Business' : 'Individual',
  );
  const [direction, setDirection] = useState<Direction>(
    routeParams.direction === 'received' ? 'received' : 'sent',
  );
  const [transactionType, setTransactionType] = useState<TransactionType>('ALL');
  const [businessKey, setBusinessKey] = useState('');
  const [items, setItems] = useState<TransferRecord[]>([]);
  const [nextToken, setNextToken] = useState<string | null>(null);
  const [pageQuery, setPageQuery] = useState<PageQuery | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const accountForHistory = async () => {
    const user = await getCurrentUser();
    const attributes = await fetchUserAttributes();
    const email = String(attributes.email || '').trim().toLowerCase();
    if (!email || !user.userId) throw new Error(t.notSignedIn);

    if (accountType === 'Individual') {
      const response: any = await client.graphql({
        query: getSMAccount,
        variables: { awsemail: email },
      });
      const account = response?.data?.getSMAccount as AccountRecord | undefined;
      if (!account) throw new Error(t.accountMissing);
      if (String(account.owner || '') !== user.userId) throw new Error(t.notSignedIn);
      return email;
    }

    const key = businessKey.trim();
    if (!key) throw new Error(t.accountMissing);
    const response: any = await client.graphql({
      query: getBizna,
      variables: { BusKntct: key },
    });
    const business = response?.data?.getBizna as AccountRecord | undefined;
    if (!business) throw new Error(t.accountMissing);
    const isAdmin = adminFields.some(
      field => String(business[field] || '').trim().toLowerCase() === email,
    );
    if (!isAdmin) throw new Error(t.adminRequired);
    return key;
  };

  const queryPage = async (query: PageQuery, token?: string | null) => {
    const operation = query.direction === 'sent'
      ? cashTransfersBySenderAccount
      : cashTransfersByReceiverAccount;
    const accountField = query.direction === 'sent' ? 'senderAccount' : 'receiverAccount';
    const response: any = await client.graphql({
      query: operation,
      variables: {
        [accountField]: query.accountKey,
        sortDirection: 'DESC',
        filter: query.filter,
        limit: 50,
        nextToken: token || undefined,
      },
    });
    const result = query.direction === 'sent'
      ? response?.data?.cashTransfersBySenderAccount
      : response?.data?.cashTransfersByReceiverAccount;
    if (!result) throw new Error('Unable to load transfer history.');
    return {
      items: (result.items || []) as TransferRecord[],
      nextToken: result.nextToken as string | null,
    };
  };

  const loadHistory = async () => {
    setIsLoading(true);
    setError('');
    setItems([]);
    setNextToken(null);
    setPageQuery(null);
    try {
      const accountKey = await accountForHistory();
      const filter: AccountRecord = { status: { eq: 'Completed' } };
      if (transactionType !== 'ALL') filter.transactionType = { eq: transactionType };
      const currentQuery = { accountKey, direction, filter };
      const page = await queryPage(currentQuery);
      setItems(page.items);
      setNextToken(page.nextToken);
      setPageQuery(currentQuery);
    } catch (loadError) {
      console.error('Cash transfer history load failed:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load transfer history.');
    } finally {
      setIsLoading(false);
    }
  };

  const loadMore = async () => {
    if (!pageQuery || !nextToken || isLoadingMore) return;
    setIsLoadingMore(true);
    setError('');
    try {
      const page = await queryPage(pageQuery, nextToken);
      setItems(current => [...current, ...page.items]);
      setNextToken(page.nextToken);
    } catch (loadError) {
      console.error('More cash transfer history load failed:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load more transfers.');
    } finally {
      setIsLoadingMore(false);
    }
  };

  const toggleButton = (selected: boolean) => [styles.toggleButton, selected && styles.toggleButtonSelected];
  const toggleText = (selected: boolean) => [styles.toggleText, selected && styles.toggleTextSelected];

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t.title}</Text>

        <Text style={styles.label}>{t.accountType}</Text>
        <View style={styles.row}>
          {(['Individual', 'Business'] as AccountType[]).map(option => {
            const selected = accountType === option;
            return (
              <Pressable
                key={option}
                onPress={() => {
                  setAccountType(option);
                  setItems([]);
                  setNextToken(null);
                  setPageQuery(null);
                }}
                style={toggleButton(selected)}
              >
                <Text style={toggleText(selected)}>{option === 'Individual' ? t.individual : t.business}</Text>
              </Pressable>
            );
          })}
        </View>

        {accountType === 'Individual' ? (
          <Text style={styles.helperText}>{t.useSignedIn}</Text>
        ) : (
          <TextInput
            value={businessKey}
            onChangeText={setBusinessKey}
            placeholder={t.businessKey}
            autoCapitalize="characters"
            style={styles.input}
          />
        )}

        <Text style={styles.label}>{t.direction}</Text>
        <View style={styles.row}>
          {(['sent', 'received'] as Direction[]).map(option => {
            const selected = direction === option;
            return (
              <Pressable
                key={option}
                onPress={() => {
                  setDirection(option);
                  setItems([]);
                  setNextToken(null);
                  setPageQuery(null);
                }}
                style={toggleButton(selected)}
              >
                <Text style={toggleText(selected)}>{option === 'sent' ? t.sent : t.received}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>{t.typeFilter}</Text>
        <View style={styles.row}>
          {(['ALL', 'B2B', 'B2C', 'C2B'] as TransactionType[]).map(option => {
            const selected = transactionType === option;
            const label = option === 'ALL' ? t.allTypes : option.toLowerCase();
            return (
              <Pressable
                key={option}
                onPress={() => {
                  setTransactionType(option);
                  setItems([]);
                  setNextToken(null);
                  setPageQuery(null);
                }}
                style={toggleButton(selected)}
              >
                <Text style={toggleText(selected)}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable disabled={isLoading} onPress={loadHistory} style={[styles.loadButton, isLoading && styles.disabled]}>
          {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.loadButtonText}>{t.load}</Text>}
        </Pressable>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        {!isLoading && !error && pageQuery && items.length === 0 ? (
          <Text style={styles.emptyText}>{t.noRecords}</Text>
        ) : null}

        {items.map(item => {
          const otherParty = direction === 'sent' ? item.receiverName : item.senderName;
          const date = new Date(item.createdAt);
          return (
            <View key={item.id} style={styles.recordCard}>
              <View style={styles.recordHeading}>
                <Text style={styles.recordType}>{item.transactionType}</Text>
                <Text style={styles.recordStatus}>{item.status}</Text>
              </View>
              <Text style={styles.recordParty}>
                {direction === 'sent' ? t.received : t.sent}: {otherParty || (direction === 'sent' ? item.receiverAccount : item.senderAccount)}
              </Text>
              <Text style={styles.recordAmount}>CHF {Number(item.amount).toLocaleString()}</Text>
              <Text style={styles.recordDetails}>
                {t.fee}: CHF {Number(item.fee).toLocaleString()}
                {direction === 'sent'
                  ? `  ·  ${t.totalDebited}: CHF ${Number(item.totalDebited).toLocaleString()}`
                  : ''}
              </Text>
              <Text style={styles.recordDetails}>
                {Number(item.enteredAmount).toLocaleString()} {item.currency} · {date.toLocaleString()}
              </Text>
              {item.description ? <Text style={styles.recordDetails}>{t.description}: {item.description}</Text> : null}
            </View>
          );
        })}

        {nextToken ? (
          <Pressable disabled={isLoadingMore} onPress={loadMore} style={[styles.loadMoreButton, isLoadingMore && styles.disabled]}>
            {isLoadingMore ? <ActivityIndicator color="#176a83" /> : <Text style={styles.loadMoreText}>{t.loadMore}</Text>}
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f3f9fb' },
  content: { padding: 20, paddingBottom: 36 },
  title: { color: '#183943', fontSize: 24, fontWeight: '700', marginBottom: 18 },
  label: { color: '#287f99', fontSize: 14, fontWeight: '700', marginBottom: 8, marginTop: 10 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  toggleButton: { alignItems: 'center', backgroundColor: '#fff', borderColor: '#bfd4da', borderRadius: 9, borderWidth: 1, flex: 1, justifyContent: 'center', minHeight: 44, padding: 8 },
  toggleButtonSelected: { backgroundColor: '#176a83', borderColor: '#176a83' },
  toggleText: { color: '#29434a', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  toggleTextSelected: { color: '#fff' },
  helperText: { color: '#52686e', fontSize: 13, marginBottom: 8 },
  input: { backgroundColor: '#fff', borderColor: '#bfd4da', borderRadius: 10, borderWidth: 1, color: '#152e35', marginBottom: 8, minHeight: 48, paddingHorizontal: 14 },
  loadButton: { alignItems: 'center', backgroundColor: '#176a83', borderRadius: 10, justifyContent: 'center', minHeight: 50, marginTop: 12 },
  loadButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  errorText: { color: '#a83232', fontSize: 14, marginTop: 12 },
  emptyText: { color: '#52686e', fontSize: 15, marginTop: 20, textAlign: 'center' },
  recordCard: { backgroundColor: '#fff', borderColor: '#d8edf3', borderRadius: 12, borderWidth: 1, marginTop: 12, padding: 14 },
  recordHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  recordType: { color: '#176a83', fontSize: 14, fontWeight: '700' },
  recordStatus: { color: '#337a51', fontSize: 12, fontWeight: '700' },
  recordParty: { color: '#29434a', fontSize: 14, marginBottom: 6 },
  recordAmount: { color: '#183943', fontSize: 19, fontWeight: '700' },
  recordDetails: { color: '#52686e', fontSize: 12, lineHeight: 18, marginTop: 4 },
  loadMoreButton: { alignItems: 'center', backgroundColor: '#eaf7fb', borderColor: '#86cfe2', borderRadius: 10, borderWidth: 1, justifyContent: 'center', minHeight: 48, marginTop: 16 },
  loadMoreText: { color: '#176a83', fontWeight: '700' },
});

export default CashTransferHistory;
