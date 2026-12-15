import React from 'react';
import { Text, SafeAreaView, ScrollView } from 'react-native';
import styles from './styles';
import { useTranslation } from 'react-i18next';
import translations from './translation';
import QuickPurchaseForm from './QuickPurchaseForm';

const MyLoanAccount = () => {
  const { i18n } = useTranslation();
  const lang = i18n.language ? i18n.language.split('-')[0] : 'en';
  const t = translations[lang] || translations.en;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.screenTitle}>{t.cashSalesTitle}</Text>

        <QuickPurchaseForm />
      </ScrollView>
    </SafeAreaView>
  );
};
export default MyLoanAccount;