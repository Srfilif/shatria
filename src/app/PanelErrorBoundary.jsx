/**
 * PanelErrorBoundary.jsx — Keeps one broken page from blanking the app.
 *
 * A class component by necessity (React has no error-boundary hook); the
 * fallback itself is a function component so the message goes through i18n.
 */

import { Component } from 'react';
import { Alert } from '@heroui/react';
import { useI18n } from '../shared/i18n/LocaleContext.jsx';

export default class PanelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error('Panel error:', error);
  }

  render() {
    if (this.state.error) {
      return <PanelErrorFallback message={this.state.error.message} />;
    }
    return this.props.children;
  }
}

function PanelErrorFallback({ message }) {
  const { t } = useI18n();
  return (
    <Alert status="danger">
      <Alert.Content>
        <Alert.Title>{t('app.sectionFailed')}</Alert.Title>
        <Alert.Description>
          <span className="font-mono text-xs">{message}</span>
        </Alert.Description>
      </Alert.Content>
    </Alert>
  );
}
