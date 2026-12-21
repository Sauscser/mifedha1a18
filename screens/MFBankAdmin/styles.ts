import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  dashboardSafeArea: {
    flex: 1,
    backgroundColor: '#f4f7fa',
  },
  dashboardContent: {
    width: '100%',
    maxWidth: 1080,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 36,
  },
  dashboardHeader: {
    marginBottom: 22,
  },
  eyebrow: {
    color: '#147c83',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  dashboardTitle: {
    color: '#17324d',
    fontSize: 28,
    fontWeight: '800',
    marginTop: 6,
  },
  dashboardSubtitle: {
    color: '#637487',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#e5ebf0',
    shadowColor: '#17324d',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  sectionTitle: {
    color: '#17324d',
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 12,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 66,
    flexGrow: 1,
    flexBasis: 280,
    margin: 6,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#e5ebf0',
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  actionCardPressed: {
    backgroundColor: '#eef7f7',
    borderColor: '#97c8ca',
  },
  actionIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#e8f4f4',
    marginRight: 11,
  },
  actionLabel: {
    flex: 1,
    color: '#263c50',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    marginRight: 8,
  },
});

export default styles;
