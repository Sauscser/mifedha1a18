import { StyleSheet } from 'react-native';
const styles = StyleSheet.create({
  image: {
    width: '100%',
    flex: 1,
    resizeMode: 'cover',
    justifyContent: 'center'
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'black'
  },
  amountTitleView: {
    backgroundColor: 'white',
    marginHorizontal: 10,
    width: 'auto',
    alignSelf: 'stretch',
    height: 40,
    borderRadius: 5,
    marginTop: 30,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'column',
    top: 10
  },
  sendAmtView: {
    backgroundColor: '#f1f5f9',
    marginHorizontal: 10,
    width: 'auto',
    alignSelf: 'stretch',
    height: 90,
    borderRadius: 20,
    marginTop: 30,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'column',
    marginBottom: 20
  },
  sendAmtText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'white',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 30
  },
  sendAmtButton: {
    backgroundColor: '#fff',
    height: 45,
    borderRadius: 30,
    marginHorizontal: 10,
    width: 'auto',
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 30,
    marginBottom: 24,
  },
  sendAmtButtonText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'black'
  },
  sendAmtInput: {
    backgroundColor: 'white',
    width: '96%',
    height: 45,
    borderRadius: 10,
    marginTop: 15,
    justifyContent: 'center',
    alignItems: 'center'
  }
});
export default styles;