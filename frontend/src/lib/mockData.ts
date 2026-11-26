import { Conversation } from '@/types/chat';

export const INITIAL_MOCK_CONVERSATIONS: Conversation[] = [
  {
    id: 'conv-1',
    title: 'Next.js App Router performance',
    createdAt: Date.now() - 3600000 * 24 * 2,
    updatedAt: Date.now() - 3600000 * 24 * 2,
    messages: [
      {
        id: 'msg-1-1',
        role: 'user',
        content: 'How can I optimize data fetching performance in Next.js App Router?',
        createdAt: Date.now() - 3600000 * 24 * 2,
      },
      {
        id: 'msg-1-2',
        role: 'assistant',
        content: `Here are key strategies to optimize data fetching in Next.js App Router:

1. Server Components: Fetch data directly in React Server Components close to where it is used. This reduces client bundle size and eliminates client-server waterfalls.

2. Parallel Fetching: Use Promise.all() when requests do not depend on each other:
\`\`\`ts
const [userData, postsData] = await Promise.all([
  getUser(userId),
  getPosts(userId)
]);
\`\`\`

3. Granular Suspense Boundaries: Wrap slow parts of the page in Suspense so the rest of the interface renders immediately without blocking.

4. Caching & Revalidation: Configure appropriate revalidation intervals using route segment configurations or cache tags.`,
        createdAt: Date.now() - 3600000 * 24 * 2 + 3000,
      },
    ],
  },
  {
    id: 'conv-2',
    title: 'TypeScript utility types comparison',
    createdAt: Date.now() - 3600000 * 24,
    updatedAt: Date.now() - 3600000 * 24,
    messages: [
      {
        id: 'msg-2-1',
        role: 'user',
        content: 'What is the difference between Pick and Omit in TypeScript?',
        createdAt: Date.now() - 3600000 * 24,
      },
      {
        id: 'msg-2-2',
        role: 'assistant',
        content: `In TypeScript, Pick and Omit are complementary utility types for creating new object types from existing ones:

- Pick<T, K>: Constructs a type by selecting a specific set of keys K from type T.
Example:
type UserPreview = Pick<User, 'id' | 'name'>;

- Omit<T, K>: Constructs a type by picking all properties from T and then removing keys K.
Example:
type UserWithoutPassword = Omit<User, 'passwordHash' | 'salt'>;

Use Pick when you want an allowlist of a few properties. Use Omit when you want almost all properties except a few sensitive or irrelevant ones.`,
        createdAt: Date.now() - 3600000 * 24 + 2000,
      },
    ],
  },
  {
    id: 'conv-3',
    title: 'Tailwind CSS best practices',
    createdAt: Date.now() - 3600000 * 3,
    updatedAt: Date.now() - 3600000 * 3,
    messages: [
      {
        id: 'msg-3-1',
        role: 'user',
        content: 'What are recommended practices for maintaining large Tailwind codebases?',
        createdAt: Date.now() - 3600000 * 3,
      },
      {
        id: 'msg-3-2',
        role: 'assistant',
        content: `Recommended practices for scaling Tailwind CSS projects:

1. Component Encapsulation: Extract repeated visual patterns into reusable React components rather than relying heavily on @apply rules.

2. Class Merging Utility: Standardize on a helper like clsx and tailwind-merge (the common cn utility) to handle conditional and override classes reliably.

3. Design System Tokens: Define semantic design tokens (colors, spacing, radiuses) in your CSS variables or theme configuration to maintain visual consistency.

4. Consistent Class Ordering: Use the official Prettier plugin for Tailwind CSS (prettier-plugin-tailwindcss) so class order is automated across the entire team.`,
        createdAt: Date.now() - 3600000 * 3 + 2500,
      },
    ],
  },
];

export const MOCK_RESPONSES = [
  `I understand your request. Here is a clear breakdown:

1. Core Concept: Focusing on clean boundaries and modular components ensures scalability and ease of maintenance.
2. Implementation: Keep state minimal and localize it near the consuming components.
3. Verification: Test edge cases and confirm responsive behavior across screen sizes.

Let me know if you would like me to expand on any specific aspect.`,

  `Here is a concise solution:

\`\`\`ts
// Modular helper function
export function processRequest<T>(input: T): { success: boolean; data: T } {
  return {
    success: true,
    data: input,
  };
}
\`\`\`

Key points:
- Type safety is preserved across all inputs.
- Handles edge cases gracefully without side effects.
- Easily testable in isolation.`,

  `That is a great question. Here are three practical approaches:

- Approach A: Simple, direct implementation with minimal dependencies. Recommended for early prototypes.
- Approach B: Cached, memoized structure for performance-critical paths.
- Approach C: Streaming or event-driven pipeline for larger workloads.

For most web applications, Approach A or B will provide the best balance of simplicity and efficiency.`,
];
