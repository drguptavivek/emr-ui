import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { EmrButton, EmrCopyButton, EmrTextInput, EmrThemeProvider, type EmrColorScheme } from '../../src';

// Expo runtime probe for emr-copy-button and emr-text-input (docs/audits). expo-clipboard is not a
// dependency, so the writers are stubs; `clip` shows what the provider received.
type Kind = 'ok' | 'reject' | 'false' | 'none';

export function CopyTextProbe({ scheme, onScheme }: { scheme: EmrColorScheme; onScheme: (s: EmrColorScheme) => void }) {
  const [clip, setClip] = useState('(empty)');
  const [log, setLog] = useState<string[]>([]);
  const [text, setText] = useState<string | null>(null);
  const [mail, setMail] = useState<string | null>('a@b.co');
  const [locked, setLocked] = useState<string | null>('fixed');
  const [hidden, setHidden] = useState<string | null>(null);
  const [limited, setLimited] = useState<string | null>(null);
  const [clearable, setClearable] = useState<string | null>('clear me');
  const emit = (e: string) => setLog(l => [e, ...l].slice(0, 4));
  const writer = (kind: Kind) =>
    kind === 'none' ? undefined
      : async (v: string) => {
          if (kind === 'reject') throw new Error('denied');
          if (kind === 'false') return false;
          setClip(v);
          return true;
        };
  const copy = (id: string, kind: Kind, extra: object = {}) => (
    <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <EmrCopyButton controlId={id} value="MRN-0042" feedbackDurationMs={3000} clipboardWriter={writer(kind)}
        onCopied={v => emit(`${id} copied ${v}`)} onCopyFailed={f => emit(`${id} failed ${f.reason}`)} {...extra} />
      <EmrButton label={`Next ${id}`} variant="outline" onPress={() => emit(`next ${id}`)} />
    </View>
  );
  return (
    <EmrThemeProvider scheme={scheme} overrides={{ controlHeight: 48 }}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: scheme === 'dark' ? '#111' : '#fff' }} contentContainerStyle={{ padding: 16, gap: 12 }}>
        <EmrButton label={scheme === 'light' ? 'Dark' : 'Light'} variant="outline" onPress={() => onScheme(scheme === 'light' ? 'dark' : 'light')} />
        <Text testID="clip" style={{ color: scheme === 'dark' ? '#fff' : '#000' }}>clip: {clip}</Text>
        <Text testID="log" numberOfLines={4} style={{ height: 100, color: scheme === 'dark' ? '#fff' : '#000' }}>{log.join('\n') || 'log: empty'}</Text>
        {copy('cb-ok', 'ok')}
        {copy('cb-none', 'none')}
        {copy('cb-reject', 'reject')}
        {copy('cb-false', 'false')}
        {copy('cb-off', 'ok', { disabled: true })}
        {copy('cb-icon', 'ok', { iconOnly: true, ariaLabel: 'Copy MRN' })}
        <EmrTextInput label="Chief complaint" value={text} onValueChange={v => { setText(v); emit(`text ${v}`); }}
          onSubmit={() => emit('submitted')} onBlur={() => emit('blur text')} hint="Hint text here" />
        <EmrTextInput label="Email" type="email" value={mail} onValueChange={setMail} error="Invalid email" />
        <EmrTextInput label="Read only" readOnly value={locked} onValueChange={v => emit(`LEAK readOnly ${v}`)} />
        <EmrTextInput label="Disabled" disabled value={locked} onValueChange={v => emit(`LEAK disabled ${v}`)} />
        <EmrTextInput label="Hidden label" labelHidden value={hidden} onValueChange={setHidden} error="Should not render" />
        <EmrTextInput label="Limited" value={limited} onValueChange={setLimited} maxLength={5} showCount />
        <EmrTextInput label="Clearable" clearable value={clearable} onValueChange={setClearable} onCleared={() => emit('cleared')} />
        <EmrTextInput label="Phone" type="tel" value={null} onValueChange={() => {}} />
        <EmrTextInput label="Site" type="url" value={null} onValueChange={() => {}} />
      </ScrollView>
    </EmrThemeProvider>
  );
}
