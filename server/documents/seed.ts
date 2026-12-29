import type { RichNode, UserId } from '../../shared/types';

function paragraph(text: string): RichNode {
  return { type: 'paragraph', content: [{ type: 'text', text }] };
}
function heading(text: string, level = 2): RichNode {
  return { type: 'heading', attrs: { level }, content: [{ type: 'text', text }] };
}
function bullets(items: string[]): RichNode {
  return {
    type: 'bulletList',
    content: items.map((text) => ({ type: 'listItem', content: [paragraph(text)] })),
  };
}

export const SEED_DOCUMENTS: {
  title: string;
  ownerId: UserId;
  content: RichNode;
  shareWith?: UserId;
}[] = [
  {
    title: 'A little space for big ideas',
    ownerId: 'maya',
    content: {
      type: 'doc',
      content: [
        heading('Good work starts with a little space.', 1),
        paragraph(
          'Welcome to Folio. A calmer home for the notes, plans, and half-formed ideas that become your team’s best work.',
        ),
        heading('Make yourself at home'),
        bullets([
          'Create a document and give your next idea a home.',
          'Select some text to try bold, italic, or underline.',
          'Import a .txt or .md file to pick up where you left off.',
          'Share a document with Leo or Nina, then switch accounts to see their view.',
        ]),
        heading('A few thoughtful details'),
        paragraph(
          'Your changes save automatically. Shared documents stay in the same place, and everyone’s access is always visible. If two people edit the same version, Folio asks you to resolve it before saving over someone else’s work.',
        ),
        {
          type: 'blockquote',
          content: [
            paragraph('Less searching for the right file. More room to do something with it.'),
          ],
        },
      ],
    },
  },
  {
    title: 'Product launch playbook',
    ownerId: 'maya',
    shareWith: 'leo',
    content: {
      type: 'doc',
      content: [
        heading('A launch worth remembering', 1),
        paragraph(
          'A shared plan for bringing our next release into the world. Keep it simple, keep it useful, and keep everyone in the loop.',
        ),
        heading('What success looks like'),
        paragraph(
          'Customers understand the problem we solve within their first minute. The first experience feels considered, and every promise on the page matches the product.',
        ),
        heading('Before we ship'),
        bullets([
          'Walk through onboarding with someone outside the team.',
          'Review the release notes and help documentation.',
          'Check the experience on a small screen.',
          'Assign an owner for launch-day questions.',
        ]),
        heading('The first week'),
        paragraph(
          'Listen closely. Collect the questions that come up more than once. Share what we learn, and turn the most useful feedback into the next iteration.',
        ),
      ],
    },
  },
  {
    title: 'Design principles',
    ownerId: 'leo',
    shareWith: 'maya',
    content: {
      type: 'doc',
      content: [
        heading('Make the useful thing feel simple.', 1),
        paragraph('Our working principles for building tools people want to come back to.'),
        heading('Clarity is a feature'),
        paragraph(
          'Use familiar language. Give each screen a clear purpose. Help people understand what just happened and what they can do next.',
        ),
        heading('Protect the work'),
        paragraph(
          'Save often, make access explicit, and never silently overwrite someone else’s changes. Trust is built in the quiet details.',
        ),
        heading('Leave room to grow'),
        bullets([
          'Start with a coherent, complete workflow.',
          'Make the common action easy to find.',
          'Add complexity when a real need justifies it.',
        ]),
      ],
    },
  },
  {
    title: 'Friday field notes',
    ownerId: 'maya',
    content: {
      type: 'doc',
      content: [
        heading('Small observations. Useful beginnings.', 1),
        paragraph(
          'A place to collect the things we noticed this week, before they disappear into a chat thread.',
        ),
        heading('What we heard'),
        bullets([
          'People want to find their recent work without remembering exact titles.',
          'Clear save feedback makes the editor feel more dependable.',
          'Sharing should explain who can do what.',
        ]),
        heading('Something to explore'),
        paragraph(
          'How might we make it easier to move from an unstructured note to a plan the whole team can work on?',
        ),
      ],
    },
  },
];
