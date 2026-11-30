import 'react-native-gesture-handler';
import 'react-native-get-random-values';
import 'react-native-url-polyfill/auto';

import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  NavigationContainer,
  type NavigatorScreenParams,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  createDrawerNavigator,
  DrawerContentScrollView,
  DrawerItemList,
} from '@react-navigation/drawer';
import BusinessPerformanceScreen from './screens/CredSls/BusinessPerformance';
import BankAdminHome from './screens/MFBankAdmin';
import RegGrp from './screens/MFBankAdmin/RegGrp';
import ClearGroupMemberLoan from './screens/MFBankAdmin/ClearGroupMemberLoan';
import AddMFKubwa from './screens/MFKubwa/AddMFKubwa';
import UpdateBankAdminAc from './screens/MFBankAdmin/Update';
import BuyFloatBnkAdm from './screens/MFNdogo/Float/BuyFloatBnkAdm';
import WithdrawBankAdmin from './screens/MFBankAdmin/Withdraw';
import ViewMFBankAdmin from './screens/MFBankAdmin/ViewMFBankAdmin';
import SyncGrpLoansOut from './screens/MFBankAdmin/SyncGrpLoansOut';
import SyncGrpdividends from './screens/MFBankAdmin/SyncGrpdividends';
import SyncGrpWithdrawals from './screens/MFBankAdmin/SyncGrpWithdrawals';
import SyncGrpBenefits from './screens/MFBankAdmin/SyncGrpBenefits';
import ViewSyncedGrpBenefits from './screens/MFBankAdmin/ViewSyncedGrpBenefits';
import ViewSyncedGrpWithdrawals from './screens/MFBankAdmin/ViewSyncedGrpWithdrawals';
import ViewSyncedGrpLoansOut from './screens/MFBankAdmin/ViewSyncedGrpLoansOut';
import ViewSyncedGrpdividends from './screens/MFBankAdmin/ViewSyncedGrpdividends';
import MiFedhaAdminOneSignIn from './screens/Settings/SignIn';
import MiFedhaAdminOneHome from './screens/Settings/SettingsHome';
import RegBankAdmin from './screens/MFBankAdmin/RegAdmin';
import CreateMiFedhaAdmin from './screens/MFAdmin/RegAdmin';
import DeactivateMiFedhaAdmin from './screens/MFAdmin/DeactivateMFAdmin/DeactivateMFNdogo';
import GroupControlTable from './screens/Settings/GroupControlTable';
import PasswordSettings from './screens/Settings/Passwords';
import PrivacySettings from './screens/Settings/Privacy';
import AlertSettings from './screens/Settings/Alert';
import TermsSettings from './screens/Settings/TC';
import CompanyDetails from './screens/Settings/VwCompDtls';
import CompanyLimits from './screens/Settings/Maximum';
import WithdrawVat from './screens/Settings/WithdrawVat';
import CompanyAbout from './screens/Settings/VwCompAbt';
import CompanyPolicy from './screens/Settings/Policy';
import CompanyAboutSettings from './screens/Settings/About';
import CompanyRecommendations from './screens/Settings/Recommendations';
import CompanyContacts from './screens/Settings/Contacts';
import UpdateExRates from './screens/MFAdmin/UpdateExRates';
import CreateExRates from './screens/Settings/CreateExRates';
import CreateAllExRates from './screens/Settings/CreateAllExRates';
import Commissions from './screens/Settings/Commissions';
import TransactionFees from './screens/Settings/TransactionFees';
import UrlLinks from './screens/UrlLinks';
import { ExchangeProvider } from './src/contexts/ExchangeContext';
import { Amplify } from 'aws-amplify';
import awsconfig from './src/aws-exports';
import { fetchUserAttributes, getCurrentUser } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/api';
import { listMiFedhaBankAdmins } from './src/graphql/queries';
import { Authenticator } from '@aws-amplify/ui-react-native';

Amplify.configure(awsconfig);

type BankAdminParamList = {
  MFBankAdmin: undefined;
  RegGrp: undefined;
  ClearGroupMemberLoan: undefined;
  AddMFKubwas: undefined;
  UpdateBankAdminAc: undefined;
  BuyFloatBnkAdm: undefined;
  WithdrawBankAdmin: undefined;
  ViewMFBankAdmin: undefined;
  SyncGrpLoansOut: undefined;
  SyncGrpdividends: undefined;
  SyncGrpWithdrawals: undefined;
  SyncGrpBenefits: undefined;
  ViewSyncedGrpBenefits: undefined;
  ViewSyncedGrpWithdrawals: undefined;
  ViewSyncedGrpLoansOut: undefined;
  ViewSyncedGrpdividends: undefined;
};

type MiFedhaAdminOneParamList = {
  Homes: undefined;
  SignIn: undefined;
  SttinsHm: undefined;
  RegBankAdmin: undefined;
  CrtAdmin: undefined;
  DeactAdms: undefined;
  GroupControlTable: undefined;
  Passwordsss: undefined;
  Privacyss: undefined;
  Alertss: undefined;
  TCss: undefined;
  VwCompDtlss: undefined;
  Maximumss: undefined;
  UpdtVatComss: undefined;
  CompAbt: undefined;
  Policyss: undefined;
  Aboutss: undefined;
  Recommendationsss: undefined;
  Contactsss: undefined;
  UpdateExRates: undefined;
  CreateExRates: undefined;
  CreateAllExRates: undefined;
  Commissionss: undefined;
  TransactionFeess: undefined;
  UrlLinks: undefined;
};

type DrawerParamList = {
  BusinessAnalytics: undefined;
  BankAdmin: NavigatorScreenParams<BankAdminParamList> | undefined;
  MiFedhaAdminOne: NavigatorScreenParams<MiFedhaAdminOneParamList> | undefined;
};

const Drawer = createDrawerNavigator<DrawerParamList, 'RootDrawer'>();
const BankAdminStack = createNativeStackNavigator<BankAdminParamList, 'BankAdminStack'>();
const MiFedhaAdminOneStack =
  createNativeStackNavigator<MiFedhaAdminOneParamList, 'MiFedhaAdminOneStack'>();
const api = generateClient();

const companyOwnerQuery = /* GraphQL */ `
  query GetCompanyOwner($AdminId: String!) {
    getCompany(AdminId: $AdminId) {
      owner
    }
  }
`;

function BankAdminNavigator() {
  return (
    <BankAdminStack.Navigator id="BankAdminStack" screenOptions={{ headerShown: false }}>
      <BankAdminStack.Screen name="MFBankAdmin" component={BankAdminHome} />
      <BankAdminStack.Screen name="RegGrp" component={RegGrp} />
      <BankAdminStack.Screen name="ClearGroupMemberLoan" component={ClearGroupMemberLoan} />
      <BankAdminStack.Screen name="AddMFKubwas" component={AddMFKubwa} />
      <BankAdminStack.Screen name="UpdateBankAdminAc" component={UpdateBankAdminAc} />
      <BankAdminStack.Screen name="BuyFloatBnkAdm" component={BuyFloatBnkAdm} />
      <BankAdminStack.Screen name="WithdrawBankAdmin" component={WithdrawBankAdmin} />
      <BankAdminStack.Screen name="ViewMFBankAdmin" component={ViewMFBankAdmin} />
      <BankAdminStack.Screen name="SyncGrpLoansOut" component={SyncGrpLoansOut} />
      <BankAdminStack.Screen name="SyncGrpdividends" component={SyncGrpdividends} />
      <BankAdminStack.Screen name="SyncGrpWithdrawals" component={SyncGrpWithdrawals} />
      <BankAdminStack.Screen name="SyncGrpBenefits" component={SyncGrpBenefits} />
      <BankAdminStack.Screen name="ViewSyncedGrpBenefits" component={ViewSyncedGrpBenefits} />
      <BankAdminStack.Screen name="ViewSyncedGrpWithdrawals" component={ViewSyncedGrpWithdrawals} />
      <BankAdminStack.Screen name="ViewSyncedGrpLoansOut" component={ViewSyncedGrpLoansOut} />
      <BankAdminStack.Screen name="ViewSyncedGrpdividends" component={ViewSyncedGrpdividends} />
    </BankAdminStack.Navigator>
  );
}

function MiFedhaAdminOneNavigator() {
  return (
    <MiFedhaAdminOneStack.Navigator
      id="MiFedhaAdminOneStack"
      initialRouteName="SignIn"
      screenOptions={{ headerShown: false }}
    >
      <MiFedhaAdminOneStack.Screen name="Homes" component={BusinessPerformanceScreen} />
      <MiFedhaAdminOneStack.Screen name="SignIn" component={MiFedhaAdminOneSignIn} />
      <MiFedhaAdminOneStack.Screen name="SttinsHm" component={MiFedhaAdminOneHome} />
      <MiFedhaAdminOneStack.Screen name="RegBankAdmin" component={RegBankAdmin} />
      <MiFedhaAdminOneStack.Screen name="CrtAdmin" component={CreateMiFedhaAdmin} />
      <MiFedhaAdminOneStack.Screen name="DeactAdms" component={DeactivateMiFedhaAdmin} />
      <MiFedhaAdminOneStack.Screen name="GroupControlTable" component={GroupControlTable} />
      <MiFedhaAdminOneStack.Screen name="Passwordsss" component={PasswordSettings} />
      <MiFedhaAdminOneStack.Screen name="Privacyss" component={PrivacySettings} />
      <MiFedhaAdminOneStack.Screen name="Alertss" component={AlertSettings} />
      <MiFedhaAdminOneStack.Screen name="TCss" component={TermsSettings} />
      <MiFedhaAdminOneStack.Screen name="VwCompDtlss" component={CompanyDetails} />
      <MiFedhaAdminOneStack.Screen name="Maximumss" component={CompanyLimits} />
      <MiFedhaAdminOneStack.Screen name="UpdtVatComss" component={WithdrawVat} />
      <MiFedhaAdminOneStack.Screen name="CompAbt" component={CompanyAbout} />
      <MiFedhaAdminOneStack.Screen name="Policyss" component={CompanyPolicy} />
      <MiFedhaAdminOneStack.Screen name="Aboutss" component={CompanyAboutSettings} />
      <MiFedhaAdminOneStack.Screen name="Recommendationsss" component={CompanyRecommendations} />
      <MiFedhaAdminOneStack.Screen name="Contactsss" component={CompanyContacts} />
      <MiFedhaAdminOneStack.Screen name="UpdateExRates" component={UpdateExRates} />
      <MiFedhaAdminOneStack.Screen name="CreateExRates" component={CreateExRates} />
      <MiFedhaAdminOneStack.Screen name="CreateAllExRates" component={CreateAllExRates} />
      <MiFedhaAdminOneStack.Screen name="Commissionss" component={Commissions} />
      <MiFedhaAdminOneStack.Screen name="TransactionFeess" component={TransactionFees} />
      <MiFedhaAdminOneStack.Screen name="UrlLinks" component={UrlLinks} />
    </MiFedhaAdminOneStack.Navigator>
  );
}

function AuthContainer({ children }: { children?: React.ReactNode }) {
  const { height } = useWindowDimensions();

  if (Platform.OS !== 'web') {
    return <Authenticator.Container>{children}</Authenticator.Container>;
  }

  return (
    <View style={styles.authPage}>
      <ScrollView
        contentContainerStyle={[
          styles.authScrollContent,
          height >= 620 ? styles.authScrollCentered : styles.authScrollTop,
        ]}
      >
        <View style={styles.authCard}>
          <View style={styles.brand}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>N</Text>
            </View>
            <View>
              <Text style={styles.brandName}>NiSenti</Text>
              <Text style={styles.brandCaption}>BUSINESS ANALYTICS</Text>
            </View>
          </View>
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  authPage: {
    flex: 1,
    backgroundColor: '#f1f6f7',
  },
  authScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    padding: 24,
  },
  authScrollCentered: {
    justifyContent: 'center',
  },
  authScrollTop: {
    justifyContent: 'flex-start',
  },
  authCard: {
    width: '100%',
    maxWidth: 460,
    padding: 32,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5ecee',
    shadowColor: '#193b40',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 28,
    elevation: 5,
  },
  drawerStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  drawerStatusText: {
    color: '#52666a',
  },
  drawerError: {
    color: '#a12622',
  },
  retryButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  retryButtonText: {
    color: '#147c83',
    fontWeight: '700',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  brandMark: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e7f4f4',
    marginRight: 12,
  },
  brandMarkText: {
    color: '#147c83',
    fontSize: 24,
    fontWeight: '700',
  },
  brandName: {
    color: '#193b40',
    fontSize: 18,
    fontWeight: '700',
  },
  brandCaption: {
    color: '#71868a',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginTop: 2,
  },
});

function AuthenticatedApp() {
  const [hasBankAdminAccess, setHasBankAdminAccess] = useState(false);
  const [hasCompanyOwnerAccess, setHasCompanyOwnerAccess] = useState(false);
  const [checkingBankAdminAccess, setCheckingBankAdminAccess] = useState(true);
  const [accessCheckError, setAccessCheckError] = useState('');

  const checkAccountAccess = useCallback(async () => {
    setCheckingBankAdminAccess(true);
    setAccessCheckError('');
    setHasBankAdminAccess(false);
    setHasCompanyOwnerAccess(false);

    try {
      const currentUser = await getCurrentUser();
      const errors: string[] = [];

      try {
        const companyResponse = await api.graphql({
          query: companyOwnerQuery,
          variables: { AdminId: "BaruchHabaB'ShemAdonai2" },
        });
        setHasCompanyOwnerAccess(
          companyResponse.data.getCompany?.owner === currentUser.userId
        );
      } catch (error) {
        console.error('Unable to check Company owner access:', error);
        errors.push('Company access');
      }

      try {
        const { email } = await fetchUserAttributes();
        if (!email) {
          throw new Error('The signed-in account does not have an email address.');
        }

        const bankAdminResponse = await api.graphql({
          query: listMiFedhaBankAdmins,
          variables: {
            filter: {
              email: { eq: email },
              status: { eq: 'AccountActive' },
            },
            limit: 1,
          },
        });
        setHasBankAdminAccess(
          bankAdminResponse.data.listMiFedhaBankAdmins.items.length > 0
        );
      } catch (error) {
        console.error('Unable to check MiFedhaBankAdmin access:', error);
        errors.push('Bank Admin access');
      }

      if (errors.length > 0) {
        setAccessCheckError(`Could not check ${errors.join(' and ')}.`);
      }
    } catch (error) {
      console.error('Unable to identify the signed-in user for access checks:', error);
      setAccessCheckError('Could not check account access.');
    } finally {
      setCheckingBankAdminAccess(false);
    }
  }, []);

  useEffect(() => {
    void checkAccountAccess();
  }, [checkAccountAccess]);

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Drawer.Navigator
          id="RootDrawer"
          initialRouteName="BusinessAnalytics"
          screenOptions={{ headerShown: true }}
          drawerContent={props => (
            <DrawerContentScrollView {...props}>
              <DrawerItemList {...props} />
              {checkingBankAdminAccess && (
                <View style={styles.drawerStatus}>
                  <ActivityIndicator size="small" color="#147c83" />
                  <Text style={styles.drawerStatusText}>Checking Bank Admin access...</Text>
                </View>
              )}
              {accessCheckError ? (
                <View>
                  <Text style={[styles.drawerStatusText, styles.drawerError]}>
                    {accessCheckError}
                  </Text>
                  <Pressable
                    onPress={() => void checkAccountAccess()}
                    style={styles.retryButton}
                  >
                    <Text style={styles.retryButtonText}>Try again</Text>
                  </Pressable>
                </View>
              ) : null}
            </DrawerContentScrollView>
          )}
        >
          <Drawer.Screen
            name="BusinessAnalytics"
            component={BusinessPerformanceScreen}
            options={{
              title: 'Business Analytics',
              drawerItemStyle: hasCompanyOwnerAccess ? undefined : { display: 'none' },
            }}
          />
          {hasBankAdminAccess && (
            <Drawer.Screen
              name="BankAdmin"
              component={BankAdminNavigator}
              options={{ title: 'Bank Admin' }}
            />
          )}
          {hasCompanyOwnerAccess && (
            <Drawer.Screen
              name="MiFedhaAdminOne"
              component={MiFedhaAdminOneNavigator}
              options={{ title: 'MiFedha Admin 1' }}
            />
          )}
        </Drawer.Navigator>
      </NavigationContainer>
      <StatusBar />
    </SafeAreaProvider>
  );
}

export default function App() {
  return (
    <Authenticator.Provider>
      <Authenticator Container={AuthContainer}>
        <ExchangeProvider>
          <AuthenticatedApp />
        </ExchangeProvider>
      </Authenticator>
    </Authenticator.Provider>
  );
}
