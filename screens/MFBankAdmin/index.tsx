import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import styles from './styles';

type DashboardAction = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: string;
};

const sections: Array<{ title: string; actions: DashboardAction[] }> = [
  {
    title: 'Account',
    actions: [
      { label: 'NiSenti Analytics', icon: 'analytics-outline', route: 'BusinessAnalytics' },
      { label: 'Register Group', icon: 'people-outline', route: 'RegGrp' },
      { label: 'Clear Group Member Loan Applications', icon: 'checkmark-done-outline', route: 'ClearGroupMemberLoan' },
      { label: 'Apply for MFKubwa Account', icon: 'business-outline', route: 'AddMFKubwas' },
      { label: 'Update Bank Admin Account', icon: 'person-circle-outline', route: 'UpdateBankAdminAc' },
      { label: 'Top up Float', icon: 'add-circle-outline', route: 'BuyFloatBnkAdm' },
      { label: 'Withdraw Earnings', icon: 'arrow-down-circle-outline', route: 'WithdrawBankAdmin' },
      { label: 'View Account', icon: 'person-outline', route: 'ViewMFBankAdmin' },
    ],
  },
  {
    title: 'Sync Group Data',
    actions: [
      { label: 'Sync Group Loans', icon: 'cloud-upload-outline', route: 'SyncGrpLoansOut' },
      { label: 'Sync Group Dividends', icon: 'cloud-upload-outline', route: 'SyncGrpdividends' },
      { label: 'Sync Group Withdrawals', icon: 'cloud-upload-outline', route: 'SyncGrpWithdrawals' },
      { label: 'Sync Group Benefits', icon: 'cloud-upload-outline', route: 'SyncGrpBenefits' },
    ],
  },
  {
    title: 'View Synced Data',
    actions: [
      { label: 'Group Benefits', icon: 'documents-outline', route: 'ViewSyncedGrpBenefits' },
      { label: 'Group Withdrawals', icon: 'documents-outline', route: 'ViewSyncedGrpWithdrawals' },
      { label: 'Group Loans', icon: 'documents-outline', route: 'ViewSyncedGrpLoansOut' },
      { label: 'Group Dividends', icon: 'documents-outline', route: 'ViewSyncedGrpdividends' },
    ],
  },
];

const BankAdminDashboard = () => {
  const navigation = useNavigation<any>();

  return (
    <SafeAreaView style={styles.dashboardSafeArea}>
      <ScrollView keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.dashboardContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.dashboardHeader}>
          <Text style={styles.eyebrow}>BANK ADMINISTRATION</Text>
          <Text style={styles.dashboardTitle}>Welcome back</Text>
          <Text style={styles.dashboardSubtitle}>
            Manage your account, group services and business analytics.
          </Text>
        </View>

        {sections.map(section => (
          <View key={section.title} style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.actionGrid}>
              {section.actions.map(action => (
                <Pressable
                  key={action.route}
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                  onPress={() => navigation.navigate(action.route)}
                  style={({ pressed }) => [
                    styles.actionCard,
                    pressed && styles.actionCardPressed,
                  ]}
                >
                  <View style={styles.actionIcon}>
                    <Ionicons name={action.icon} size={21} color="#147c83" />
                  </View>
                  <Text style={styles.actionLabel}>{action.label}</Text>
                  <Ionicons name="chevron-forward" size={17} color="#718096" />
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

export default BankAdminDashboard;
