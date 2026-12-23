import React from 'react';
import { StyleProp, StyleSheet, ViewStyle } from 'react-native';

type PdfViewerProps = {
  source: { uri: string };
  style?: StyleProp<ViewStyle>;
  onError?: () => void;
  trustAllCerts?: boolean;
  horizontal?: boolean;
  enablePaging?: boolean;
  enableAnnotationRendering?: boolean;
  fitPolicy?: number;
};

const PdfViewer = ({ source, style, onError }: PdfViewerProps) => React.createElement('iframe', {
  src: source.uri,
  title: 'PDF preview',
  onError,
  style: StyleSheet.flatten(style) as React.CSSProperties,
});

export default PdfViewer;
