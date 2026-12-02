'use client';

import Link from 'next/link';
import { createElement, useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { EmrBadgeView, EmrThemeProvider, useEmrTheme, type EmrColorScheme } from '../../src';
import { GalleryThemeStudio, RADIUS_OPTIONS, useGalleryTheme, type CustomThemeState } from './theme-studio';
import { HarnessForm } from '../harness-form';
import { galleryGroups } from './index';
import { resolveSitePublicUrl } from './parity/lit-element-host';
import { ParityWorkbench } from './parity/parity-workbench';
import { EMR_REGISTRY_MANIFEST } from './registry-manifest';

type SiteTab = 'showcase' | 'parity' | 'lit' | 'registry' | 'form' | 'theme';
type FrameworkTab = 'react' | 'angular' | 'expo' | 'lit';

function Section({
  id,
  title,
  radiusPx,
  render: Render,
}: {
  id: string;
  title: string;
  radiusPx: number;
  render: () => React.ReactNode;
}) {
  const t = useEmrTheme();
  return (
    <View
      nativeID={`gallery-${id}`}
      style={{
        gap: 12,
        padding: 16,
        borderWidth: 1,
        borderRadius: Math.max(0, radiusPx + 2),
        borderColor: t.border,
        backgroundColor: t.surface,
      }}
    >
      <Text role="heading" aria-level={3} style={{ color: t.textMuted, fontSize: t.textSm, fontWeight: '700', fontFamily: t.fontFamily }}>
        {title}
      </Text>
      <Render />
    </View>
  );
}

function RegistryCard({
  item,
  framework,
}: {
  item: (typeof EMR_REGISTRY_MANIFEST.items)[number];
  framework: FrameworkTab;
}) {
  const t = useEmrTheme();
  const [expanded, setExpanded] = useState(false);

  const cliCmd =
    item.name === 'foundations'
      ? `pnpm emr init --framework ${framework}`
      : `pnpm emr add ${item.name} --framework ${framework}`;

  const importSnippet =
    framework === 'angular'
      ? item.angular.import
      : framework === 'expo'
        ? item.expo.import
        : framework === 'lit'
          ? item.lit.import
          : item.react.import;

  const targetFiles =
    framework === 'angular'
      ? item.angular.files
      : framework === 'expo'
        ? item.expo.files
        : framework === 'lit'
          ? item.lit.files
          : item.react.files;

  const componentLabel =
    framework === 'lit'
      ? 'litName' in item
        ? item.litName
        : 'EmrLitElement'
      : framework === 'angular'
        ? 'id' in item
          ? item.id
          : 'emr.css'
        : 'reactName' in item
          ? item.reactName
          : 'EmrThemeProvider';
  const selectorLabel = 'selector' in item && item.selector ? `<${item.selector}>` : 'foundations';
  const litStatus = framework === 'lit' && 'rendererStatus' in item.lit ? item.lit.rendererStatus : undefined;

  return (
    <View
      style={{
        gap: 10,
        padding: 16,
        borderWidth: 1,
        borderRadius: 12,
        borderColor: t.border,
        backgroundColor: t.surface,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
        <View style={{ gap: 4, flex: 1, minWidth: 220 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <EmrBadgeView badge={{ label: `L${item.layer} · ${item.layerName}`, tone: 'info' }} />
            <Text style={{ color: t.text, fontSize: t.textLg, fontWeight: '700' }}>{componentLabel}</Text>
            <Text style={{ color: t.textMuted, fontSize: t.textSm, fontFamily: t.fontMono }}>{selectorLabel}</Text>
          </View>
          <Text style={{ color: t.textMuted, fontSize: t.textSm }}>{item.description}</Text>
          <Text style={{ color: t.textMuted, fontSize: t.textXs }}>
            Specialty / workflow: {item.categories.map((category) => EMR_REGISTRY_MANIFEST.categories[category]).join(' · ')}
          </Text>
        </View>
        <EmrBadgeView badge={litStatus === 'renderer'
          ? { label: 'Lit renderer', tone: 'info' }
          : { label: item.status, tone: item.status === 'stable' ? 'success' : 'neutral' }} />
      </View>

      <View
        style={{
          padding: 10,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: t.border,
          backgroundColor: t.surfaceSoft,
          gap: 6,
        }}
      >
        <Text style={{ color: t.textMuted, fontSize: t.textXs, fontWeight: '700' }}>
          CLI INSTALL ({framework.toUpperCase()})
        </Text>
        <Text selectable style={{ color: t.text, fontSize: t.textSm, fontFamily: t.fontMono }}>
          {cliCmd}
        </Text>
        <Text style={{ color: t.textMuted, fontSize: t.textXs, fontWeight: '700', marginTop: 4 }}>
          PACKAGE IMPORT
        </Text>
        <Text selectable style={{ color: t.text, fontSize: t.textSm, fontFamily: t.fontMono }}>
          {importSnippet}
        </Text>
        {framework === 'lit' && 'vendorInit' in item.lit ? (
          <>
            <Text style={{ color: t.textMuted, fontSize: t.textXs, fontWeight: '700', fontFamily: t.fontMono }}>
              VENDORED SOURCE SETUP
            </Text>
            <Text selectable style={{ color: t.text, fontSize: t.textSm, fontFamily: t.fontMono }}>
              {item.lit.vendorInit}
            </Text>
          </>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <Text style={{ color: t.textMuted, fontSize: t.textXs }}>
            Dependencies ({item.registryDependencies.length}):
          </Text>
          {item.registryDependencies.length === 0 ? (
            <Text style={{ color: t.textMuted, fontSize: t.textXs }}>none</Text>
          ) : (
            item.registryDependencies.map((dep) => (
              <View
                key={dep}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: t.border,
                  backgroundColor: t.background,
                }}
              >
                <Text style={{ color: t.text, fontSize: t.textXs, fontFamily: t.fontMono }}>{dep}</Text>
              </View>
            ))
          )}
        </View>

        <Pressable
          role="button"
          onPress={() => setExpanded((prev) => !prev)}
          style={{
            minHeight: 36,
            paddingHorizontal: 12,
            justifyContent: 'center',
            borderRadius: 8,
            borderWidth: 1,
            borderColor: t.border,
            backgroundColor: t.background,
          }}
        >
          <Text style={{ color: t.text, fontSize: t.textXs, fontWeight: '600' }}>
            {expanded ? 'Hide source files' : `Show files (${targetFiles.length})`}
          </Text>
        </Pressable>
      </View>

      {expanded ? (
        <View
          style={{
            padding: 10,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: t.border,
            backgroundColor: t.background,
            gap: 4,
          }}
        >
          <Text style={{ color: t.textMuted, fontSize: t.textXs, fontWeight: '700' }}>
            BUNDLED SOURCE FILES ({framework.toUpperCase()})
          </Text>
          {targetFiles.map((f) => (
            <Text key={f} selectable style={{ color: t.text, fontSize: t.textXs, fontFamily: t.fontMono }}>
              • {f}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Surface({
  scheme,
  onScheme,
  customTheme,
  onCustomTheme,
}: {
  scheme: EmrColorScheme;
  onScheme: (s: EmrColorScheme) => void;
  customTheme: CustomThemeState;
  onCustomTheme: (next: CustomThemeState | ((current: CustomThemeState) => CustomThemeState)) => void;
}) {
  const t = useEmrTheme();
  const [tab, setTab] = useState<SiteTab>('showcase');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const [selectedLayer, setSelectedLayer] = useState<number | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [framework, setFramework] = useState<FrameworkTab>('lit');
  const [query, setQuery] = useState('');
  const [customizerOpen, setCustomizerOpen] = useState(true);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const urlTab = new URLSearchParams(window.location.search).get('tab');
    if (
      urlTab === 'parity' ||
      urlTab === 'showcase' ||
      urlTab === 'lit' ||
      urlTab === 'registry' ||
      urlTab === 'form' ||
      urlTab === 'theme'
    ) {
      setTab(urlTab);
      setCustomizerOpen(urlTab !== 'parity' && urlTab !== 'registry');
    }
  }, []);

  const selectTab = (next: SiteTab) => {
    setTab(next);
    setCustomizerOpen(next === 'theme' || (next !== 'parity' && next !== 'registry' && customizerOpen));
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      if (next !== 'parity') {
        url.searchParams.delete('component');
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };

  const trimmedQuery = query.trim().toLowerCase();
  const radiusPx = RADIUS_OPTIONS[customTheme.radius].px;

  const filteredGroups = useMemo(() => {
    return galleryGroups
      .filter((g) => selectedGroupId === 'all' || g.id === selectedGroupId)
      .map((g) => {
        if (!trimmedQuery) return g;
        const groupMatches = g.title.toLowerCase().includes(trimmedQuery) || g.id.toLowerCase().includes(trimmedQuery);
        if (groupMatches) return g;
        return {
          ...g,
          sections: g.sections.filter(
            (s) => s.title.toLowerCase().includes(trimmedQuery) || s.id.toLowerCase().includes(trimmedQuery)
          ),
        };
      })
      .filter((g) => g.sections.length > 0);
  }, [selectedGroupId, trimmedQuery]);

  const filteredRegistryItems = useMemo(() => {
    return EMR_REGISTRY_MANIFEST.items.filter((item) => {
      if (selectedLayer !== 'all' && item.layer !== selectedLayer) return false;
      if (selectedCategory !== 'all' && !item.categories.some((category) => category === selectedCategory)) return false;
      if (!trimmedQuery) return true;
      const reactName = 'reactName' in item ? item.reactName : '';
      return (
        item.name.toLowerCase().includes(trimmedQuery) ||
        reactName.toLowerCase().includes(trimmedQuery) ||
        item.description.toLowerCase().includes(trimmedQuery) ||
        item.categories.some((category) => EMR_REGISTRY_MANIFEST.categories[category].toLowerCase().includes(trimmedQuery))
      );
    });
  }, [selectedLayer, selectedCategory, trimmedQuery]);

  const pillButton = (key: string, label: string, active: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      role="button"
      aria-pressed={active}
      onPress={onPress}
      style={{
        minHeight: 38,
        paddingHorizontal: 12,
        justifyContent: 'center',
        borderRadius: radiusPx,
        borderWidth: 1,
        borderColor: active ? t.primary : t.border,
        backgroundColor: active ? t.primarySoft : t.surface,
      }}
    >
      <Text style={{ color: active ? t.primaryContrast : t.text, fontWeight: '600', fontSize: t.textSm, fontFamily: t.fontFamily }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, minHeight: '100vh' as unknown as number, backgroundColor: t.background }}>
      {/* Top sticky header */}
      <View
        style={{
          borderBottomWidth: 1,
          borderColor: t.border,
          backgroundColor: t.surface,
          paddingHorizontal: 24,
          paddingVertical: 14,
          gap: 12,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, maxWidth: tab === 'parity' ? undefined : 1400, width: '100%', alignSelf: 'center' }}>
          <View style={{ gap: 2 }}>
            <Text role="heading" aria-level={1} style={{ color: t.text, fontSize: t.textXl, fontWeight: '700', fontFamily: t.fontFamily }}>
              Developer tools
            </Text>
            <Link href="/" style={{ color: t.primaryContrast, fontSize: t.textSm, fontFamily: t.fontFamily }}>
              Back to component gallery
            </Link>
          </View>

          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {pillButton('tab-parity', `Parity Workbench · React ⇄ Lit (${EMR_REGISTRY_MANIFEST.totalItems - 1})`, tab === 'parity', () => selectTab('parity'))}
            {pillButton('tab-showcase', `Interactive Showcase (${galleryGroups.length} groups)`, tab === 'showcase', () => selectTab('showcase'))}
            {pillButton('tab-lit', 'Lit Web Components (<emr-*>)', tab === 'lit', () => selectTab('lit'))}
            {pillButton('tab-registry', `Shadcn Registry (${EMR_REGISTRY_MANIFEST.totalItems} items)`, tab === 'registry', () => selectTab('registry'))}
            {pillButton('tab-form', 'OPD Clinical Form Demo', tab === 'form', () => selectTab('form'))}
            {pillButton('tab-theme', 'Theme & Typography Studio', tab === 'theme', () => selectTab('theme'))}
            {pillButton(
              'btn-customizer',
              customizerOpen ? 'Hide Theme & Typography Studio' : 'Customize Design & Typography',
              customizerOpen,
              () => setCustomizerOpen((v) => !v),
            )}
            {pillButton('link-lit', 'Standalone Lit App ↗', false, () => {
              void Linking.openURL(resolveSitePublicUrl('lit/index.html'));
            })}
            {pillButton('link-storybook', 'Angular Storybook ↗', false, () => {
              void Linking.openURL(process.env.NODE_ENV === 'development' ? 'http://localhost:6006/' : resolveSitePublicUrl('storybook/index.html'));
            })}
            <Pressable
              role="button"
              onPress={() => onScheme(scheme === 'light' ? 'dark' : 'light')}
              style={{
                minHeight: 38,
                paddingHorizontal: 14,
                justifyContent: 'center',
                borderRadius: radiusPx,
                borderWidth: 1,
                borderColor: t.primaryBorder,
                backgroundColor: t.primarySoft,
              }}
            >
              <Text style={{ color: t.primaryContrast, fontWeight: '600', fontSize: t.textSm, fontFamily: t.fontFamily }}>
                {scheme === 'light' ? 'Dark theme' : 'Light theme'}
              </Text>
            </Pressable>
          </View>
        </View>

        {customizerOpen || tab === 'theme' ? (
          <View style={{ maxWidth: tab === 'parity' ? undefined : 1400, width: '100%', alignSelf: 'center' }}>
            <GalleryThemeStudio customTheme={customTheme} onCustomTheme={onCustomTheme} />
          </View>
        ) : null}

        {tab !== 'form' && tab !== 'parity' && tab !== 'theme' ? (
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', flexWrap: 'wrap', maxWidth: 1400, width: '100%', alignSelf: 'center' }}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={
                tab === 'showcase'
                  ? 'Filter interactive components (e.g. prescribing, banner, pedigree, chart, table)...'
                  : 'Search the registry by component or clinical area…'
              }
              placeholderTextColor={t.textMuted}
              aria-label="Search components"
              style={{
                flex: 1,
                minWidth: 260,
                minHeight: 44,
                paddingHorizontal: 12,
                borderRadius: radiusPx,
                borderWidth: 1,
                borderColor: t.border,
                backgroundColor: t.background,
                color: t.text,
                fontSize: t.textSm,
                fontFamily: t.fontFamily,
              }}
            />
            {tab === 'registry' ? (
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {pillButton('fw-lit', 'Lit Web Components', framework === 'lit', () => setFramework('lit'))}
                {pillButton('fw-react', 'React Web', framework === 'react', () => setFramework('react'))}
                {pillButton('fw-angular', 'Angular', framework === 'angular', () => setFramework('angular'))}
                {pillButton('fw-expo', 'Expo / RN', framework === 'expo', () => setFramework('expo'))}
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {tab === 'theme' ? (
        <View style={{ flex: 1, maxWidth: 1400, width: '100%', alignSelf: 'center', padding: 20, gap: 12 }}>
          <Text role="heading" aria-level={2} style={{ color: t.text, fontSize: t.textXl, fontWeight: '700', fontFamily: t.fontFamily }}>Theme &amp; typography</Text>
          <Text style={{ color: t.textMuted, fontSize: t.textMd, fontFamily: t.fontFamily }}>Theme, typography, density, and shape settings also update the main component gallery.</Text>
        </View>
      ) : tab === 'parity' ? (
        <ParityWorkbench radiusPx={radiusPx} />
      ) : tab === 'form' ? (
        <HarnessForm title="emr-react · Live OPD Clinical Form" />
      ) : tab === 'lit' ? (
        <View style={{ flex: 1, maxWidth: 1400, width: '100%', alignSelf: 'center', padding: 16, gap: 12 }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              padding: 12,
              borderRadius: radiusPx,
              borderWidth: 1,
              borderColor: t.primaryBorder,
              backgroundColor: t.surface,
            }}
          >
            <View style={{ gap: 2 }}>
              <Text style={{ color: t.text, fontSize: t.textMd, fontWeight: '700', fontFamily: t.fontFamily }}>
                {'Lit Web Components (@drguptavivek/emr-elements) · Native Shadow DOM Custom Elements (<emr-*>)'}
              </Text>
              <Text style={{ color: t.textMuted, fontSize: t.textXs, fontFamily: t.fontMono }}>
                pnpm emr init --framework lit && pnpm emr add emr-prescribing-table emr-pacs-viewer emr-specialty-exam-matrix emr-inpatient-mar emr-encounter-summary-print --framework lit
              </Text>
            </View>
            <Pressable
              role="button"
              onPress={() => {
                void Linking.openURL(resolveSitePublicUrl('lit/index.html'));
              }}
              style={{
                minHeight: 34,
                paddingHorizontal: 12,
                justifyContent: 'center',
                borderRadius: radiusPx,
                borderWidth: 1,
                borderColor: t.primary,
                backgroundColor: t.primarySoft,
              }}
            >
              <Text style={{ color: t.primaryContrast, fontSize: t.textXs, fontWeight: '700', fontFamily: t.fontFamily }}>
                Open Full-Screen Lit Web App (/lit/index.html) ↗
              </Text>
            </Pressable>
          </View>
          {Platform.OS === 'web'
            ? createElement('iframe' as unknown as React.ComponentType<Record<string, unknown>>, {
                src: './lit/index.html',
                title: 'EMR Lit Web Components Live Workstation',
                style: {
                  width: '100%',
                  minHeight: '82vh',
                  border: '1px solid ' + t.border,
                  borderRadius: String(radiusPx) + 'px',
                  background: t.surface,
                },
              })
            : null}
        </View>
      ) : tab === 'registry' ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 24, gap: 16, maxWidth: 1400, width: '100%', alignSelf: 'center' }}
        >
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {pillButton('layer-all', `All Layers (${EMR_REGISTRY_MANIFEST.totalItems})`, selectedLayer === 'all', () => setSelectedLayer('all'))}
            {([0, 1, 2, 3, 4, 5, 6] as const).map((layerNum) =>
              pillButton(
                `layer-${layerNum}`,
                `L${layerNum} · ${EMR_REGISTRY_MANIFEST.layers[layerNum]}`,
                selectedLayer === layerNum,
                () => setSelectedLayer(layerNum)
              )
            )}
          </View>

          <View style={{ gap: 6, alignItems: 'flex-start' }}>
            <Text nativeID="registry-category-label" style={{ color: t.textMuted, fontSize: t.textSm, fontWeight: '700' }}>
              Specialty / workflow
            </Text>
            {Platform.OS === 'web' ? createElement('select', {
              'aria-labelledby': 'registry-category-label',
              value: selectedCategory,
              onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setSelectedCategory(event.target.value),
              style: {
                minHeight: 40,
                maxWidth: '100%',
                padding: '0 12px',
                borderRadius: radiusPx,
                border: `1px solid ${t.border}`,
                backgroundColor: t.surface,
                color: t.text,
                fontFamily: t.fontFamily,
                fontSize: t.textSm,
              },
            },
              createElement('option', { value: 'all' }, 'All specialties and workflows'),
              ...Object.entries(EMR_REGISTRY_MANIFEST.categories).map(([key, label]) =>
                createElement('option', { key, value: key }, label)
              )
            ) : null}
          </View>

          <Text role="status" style={{ color: t.textMuted, fontSize: t.textSm }}>
            Showing {filteredRegistryItems.length} of {EMR_REGISTRY_MANIFEST.totalItems} installable registry entries
          </Text>

          {filteredRegistryItems.map((item) => (
            <RegistryCard key={item.name} item={item} framework={framework} />
          ))}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, flexDirection: 'row', maxWidth: 1400, width: '100%', alignSelf: 'center' }}>
          {/* Left sidebar navigation for the interactive groups */}
          <ScrollView
            style={{
              width: 260,
              maxWidth: 260,
              flexGrow: 0,
              borderRightWidth: 1,
              borderColor: t.border,
              backgroundColor: t.surface,
            }}
            contentContainerStyle={{ padding: 12, gap: 4 }}
          >
            <Text style={{ color: t.textMuted, fontSize: t.textXs, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 4 }}>
              LAYERS & GROUPS
            </Text>
            <Pressable
              role="button"
              aria-pressed={selectedGroupId === 'all'}
              onPress={() => setSelectedGroupId('all')}
              style={{
                minHeight: 36,
                paddingHorizontal: 10,
                justifyContent: 'center',
                borderRadius: radiusPx,
                backgroundColor: selectedGroupId === 'all' ? t.primarySoft : 'transparent',
              }}
            >
              <Text style={{ color: selectedGroupId === 'all' ? t.primaryContrast : t.text, fontWeight: '500', fontSize: t.textSm }}>
                All Groups ({galleryGroups.length})
              </Text>
            </Pressable>
            {galleryGroups.map((g) => {
              const active = selectedGroupId === g.id;
              return (
                <Pressable
                  key={g.id}
                  role="button"
                  aria-pressed={active}
                  onPress={() => setSelectedGroupId(g.id)}
                  style={{
                    minHeight: 36,
                    paddingHorizontal: 10,
                    justifyContent: 'center',
                    borderRadius: radiusPx,
                    backgroundColor: active ? t.primarySoft : 'transparent',
                  }}
                >
                  <Text style={{ color: active ? t.primaryContrast : t.text, fontWeight: '500', fontSize: t.textSm }}>
                    {g.title} ({g.sections.length})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Main interactive component canvas */}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 24, gap: 24 }}
          >
            {filteredGroups.length === 0 ? (
              <Text style={{ color: t.textMuted, fontSize: t.textMd }}>
                No components match "{query}".
              </Text>
            ) : null}
            {filteredGroups.map((group) => (
              <View key={group.id} nativeID={`group-${group.id}`} style={{ gap: 12 }}>
                <Text role="heading" aria-level={2} style={{ color: t.text, fontSize: t.textXl, fontWeight: '700', fontFamily: t.fontFamily }}>
                  {group.title}
                </Text>
                {group.sections.map((section) => (
                  <Section key={section.id} radiusPx={radiusPx} {...section} />
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

export function GalleryPage() {
  const { scheme, setScheme, customTheme, setCustomTheme, overrides } = useGalleryTheme();

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const ensureStylesheet = (id: string, href: string) => {
      if (document.getElementById(id)) return;
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = href;
      document.head.appendChild(link);
    };
    ensureStylesheet('emr-lit-tokens-css', resolveSitePublicUrl('lit/emr.css'));
    ensureStylesheet('emr-lit-print-css', resolveSitePublicUrl('lit/emr-print.css'));
  }, []);

  return (
    <EmrThemeProvider scheme={scheme} overrides={overrides}>
      <Surface scheme={scheme} onScheme={setScheme} customTheme={customTheme} onCustomTheme={setCustomTheme} />
    </EmrThemeProvider>
  );
}
