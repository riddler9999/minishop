# Third-party Agent Skills

Bundled with the MiniShop Agent Plugins package using `skills/<name>/SKILL.md`.

| Skill | Pinned upstream commit | License | Modifications |
| --- | --- | --- | --- |
| [frontend-design](https://github.com/anthropics/skills/tree/dbd4588f9e1033efb41dad4bef2f7947c8993d44/skills/frontend-design) | `dbd4588f9e1033efb41dad4bef2f7947c8993d44` | Apache-2.0, bundled LICENSE.txt | MiniShop runtime scope and modification/source notice; original guidance retained. |
| [ecommerce-landing-page](https://github.com/nexscope-ai/eCommerce-Skills/tree/ee0fb29433d02ccc22e3e6cea9ab4586d49fd42e/ecommerce-landing-page) | `ee0fb29433d02ccc22e3e6cea9ab4586d49fd42e` | MIT, bundled LICENSE.txt | MiniShop runtime scope and modification/source notice; original guidance retained. |

Upstream SKILL.md Git blob SHA: frontend-design `a5333457c414d20d625f307df945842c0952ecc3`; ecommerce-landing-page `725d21bc1988216800dcc012420970b04ddedab9`.

The existing minishop-seller skill coordinates the runtime workflow. No external shell scripts, API credentials or installer execution are required. Freeform renderer and tools are tracked in #196; this skill addition does not implement them. OpenAI frontend-app-builder and Vercel web-design-guidelines were evaluated as references but are not redistributed because a suitable license was not verified at the inspected source revisions.
