import Link from 'next/link';
import { COMPONENT_LAYERS } from '../../../gallery/component-concepts';
import styles from './concepts.module.css';
import QuestionExample from './question-example';

export const metadata = { title: 'Concepts | EMR Components' };

export default function ConceptsPage() {
  return (
    <main className={`emr-root ${styles['page']}`}>
      <div className={styles['content']}>
        <nav aria-label="Gallery" className={styles['nav']}>
          <Link href="/">Components</Link>
          <span aria-current="page">Concepts</span>
        </nav>
        <header className={styles['header']}>
          <h1>Component concepts</h1>
          <p>Use a building block for an input, action, or layout. Use a record field for one answer and a structure to bring multiple answers together.</p>
        </header>
        <section className={styles['examples']} aria-labelledby="examples-heading">
          <h2 id="examples-heading">Choosing a control</h2>
          <dl className={styles['comparisons']}>
            <div>
              <dt>Priority and laterality</dt>
              <dd>Use two <Link href="/#emr-select">Select</Link> controls, one for each answer. A searchable multi-select picks several values from one set of options.</dd>
            </div>
            <div>
              <dt>One option and one answer</dt>
              <dd>A <Link href="/#emr-radio">Radio</Link> represents one option. A <Link href="/#emr-radio-group">Radio Group</Link> lets the user choose one answer from several options.</dd>
            </div>
            <div>
              <dt>Two controls and one record item</dt>
              <dd><Link href="/#emr-paired-input">Paired Input</Link> edits two values. <Link href="/#emr-paired-field">Paired Field</Link> records them together, for example as blood pressure, with assessment status and validation.</dd>
            </div>
          </dl>
        </section>
        <section className={styles['examples']} aria-labelledby="question-heading">
          <h2 id="question-heading">What a question looks like</h2>
          <p>A label names the answer. Keep a short instruction or note visible. Put an optional tip or worked example behind Help.</p>
          <div className={styles['question']}>
            <QuestionExample />
          </div>
          <p>Use the <Link href="/#emr-field-frame">Field Frame</Link> to give different inputs the same label, note, and Help treatment. Use a <Link href="/#emr-section-card">Section Card</Link> to give several questions a shared heading and instructions.</p>
        </section>
        <section className={styles['examples']} aria-labelledby="width-heading">
          <h2 id="width-heading">How wide a field should be</h2>
          <p>In a <Link href="/#emr-clinical-form">Clinical Form</Link>, short text and readings use three of twelve columns. Standard choices use six and searchable choices use nine. Coded diagnoses and multiline advice get a full row. The field’s <code>span</code> can override the default. Fields stack on narrow screens.</p>
          <p>A <Link href="/#emr-number-input">Number Input</Link> shows about five characters by default. Increase <code>inputChars</code> when users need to see a longer number. Enable <code>showSteppers</code> when increment and decrement buttons help.</p>
        </section>
        <section className={styles['examples']} aria-labelledby="trigger-heading">
          <h2 id="trigger-heading">Actions and navigation</h2>
          <ul className={styles['actions']}>
            <li><Link href="/#emr-icon-button">Icon Button</Link> for one labeled action such as play or pause. Use it inline for edit, add, view, delete, copy, move, or visibility actions. Keep the action name accessible and let the layout position floating buttons.</li>
            <li><Link href="/#emr-search-input">Search Input</Link> for entering a query, or <Link href="/#emr-search-select">Search Select</Link> for picking one or more matching options.</li>
            <li><Link href="/#emr-menu">Menu</Link> to open actions from a button, or <Link href="/#emr-split-button">Split Button</Link> for a primary action plus a menu of alternatives.</li>
            <li><Link href="/#emr-popover">Popover</Link> for anchored help or content, or <Link href="/#emr-sheet">Sheet</Link> for a larger panel.</li>
            <li><Link href="/#emr-pagination">Pagination</Link> for compact navigation through pages of results.</li>
          </ul>
        </section>
        <section aria-labelledby="layers-heading">
          <h2 id="layers-heading">How components fit together</h2>
          <p>Fields use building blocks. Structures organize fields. Workflows add actions such as signing or verifying. Recipes supply definitions to existing components, and authoring tools create those definitions.</p>
          <ul className={styles['layers']}>
            {COMPONENT_LAYERS.map((item) => (
              <li key={item.layer}>
                <h3>{item.name} <span>L{item.layer}</span></h3>
                <p>{item.detail}</p>
                {'example' in item && <Link href={`/#${item.example.selector}`}>View {item.example.label}</Link>}
              </li>
            ))}
          </ul>
        </section>
        <footer className={styles['developerTools']}>
          <h2>Developer tools</h2>
          <p>The <Link href="/">component gallery</Link> is the main place to browse, compare, and install components. Use these tools for renderer development and verification.</p>
          <ul className={styles['actions']}>
            <li><Link href="/theme-studio/?tab=parity">Parity workbench</Link></li>
            <li><Link href="/theme-studio/?tab=showcase">Interactive fixtures</Link></li>
            <li><Link href="/theme-studio/?tab=registry">Registry explorer</Link></li>
            <li>{process.env.NODE_ENV === 'development'
              ? <a href="http://localhost:6006/">Storybook</a>
              : <Link href="/storybook/">Storybook</Link>}</li>
          </ul>
        </footer>
      </div>
    </main>
  );
}
