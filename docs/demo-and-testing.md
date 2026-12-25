# Demo script and testing plan

## Five-minute demo

Before you start: use Chrome with a working microphone, open a new practice shop, and speak one test sentence. If the room is noisy or the internet drops, type the same sentences. The result is identical.

| Time | Do this | Point to make |
|---|---|---|
| 0:00 | Introduce Amina, who is blind and runs a small shop. Turn the screen away from the audience. | Listen the way she does. |
| 0:30 | "I have sold three packets of sugar and two litres of cooking oil." Wait, then say "Yes". | It reads back KES 1,120 before saving. No second press was needed. |
| 1:30 | "How many packets of sugar do I have remaining?" | 17. The stock changed by itself. |
| 2:00 | "How much have I sold today?" | KES 5,620: the day's 4,500 plus this sale. |
| 2:20 | "Mary took two packets of sugar on credit", then "Yes". | Credit is how small shops work. A new name is pointed out, in case it was misheard. |
| 3:00 | "Who owes me money?" | KES 1,210: Mama Njeri, Mary and Otieno. No notebook to read. |
| 3:20 | "I sold two hundred sugar." | It refuses, and says why. |
| 3:40 | "Undo", then "Yes". | Mistakes are safe. Mary's debt is gone as well. |
| 4:00 | "Read my messages", then "Yes". | The reply uses real stock and prices. |
| 4:30 | Sign out. On the first page choose **Kiswahili**, press the yellow button and say "Nimeuza pakiti tatu za sukari". | The same shop in Kiswahili, before anyone signs up. |

## Testing with disabled entrepreneurs

Automated checks passed, but no disabled person has tested SautiBiz yet. Do this before claiming that it works for them.

**Who:** at least five people who run or have run a business. Include blind screen reader users, people with low vision, people with limited hand movement, and people who find reading hard. Recruit through disabled people's organisations, and pay everyone for their time.

**Setting:** their own phone, their usual assistive technology, and their preferred language. Get spoken or written consent, and explain that the app is being tested, not them.

**Tasks:** describe the goal, never the words to say.

1. Set up a new shop with two products you really sell.
2. Record that you sold some sugar and bread.
3. Find out how much sugar is left.
4. You made a mistake in the last sale. Fix it.
5. A customer you know takes something and will pay later. Write that down.
6. Find out how the day went, and who owes you money.
7. Answer a customer who is asking about a price.

**Record for each task:**

| Measure | Aim |
|---|---|
| Finished without help | 4 of 5 people |
| Sentences understood the first time | 80% |
| Wrong entries saved without the person noticing | 0 |
| Ease, from 1 to 5, in their own words | 4 or more |

Then ask: What annoyed you? What would stop you using this in your shop? Who would you want to see your sales?

Any wrong entry that is saved unnoticed is the most serious result possible. Fix it before anything else.

## How well the AI understands Kiswahili

Tested on 24 December 2026 with typed sentences: first 47 in Kiswahili, Sheng and mixed speech, then 40 new ones for the two best models, 30 in Kiswahili or mixed speech and 10 in English.

| Model on Workers AI | First 47 | New 40 | Usual time |
|---|---|---|---|
| Inkling 2 Small (backup) | 47 | 39 | 1.5 s |
| DeepSeek V4.1 Flash (used first) | 46 | 39 | 1.1 s |
| Qwen 3.8 27B | 43 | | 2.1 s |
| gpt-oss-120b | 40 | | 2.3 s |
| Llama 3.3 70B | 21 | | 1.7 s |
| Built-in parser | about 32 | | instant |

The instructions were then made clearer, and DeepSeek understood 86 of all 87. Its answers vary a little between runs, so when it does not understand, the built-in parser also tries, for questions only.

Neither chosen model got a number wrong. DeepSeek goes first because it is faster and costs about a quarter as much. Gemma 4 26B and Llama 4 Scout made more mistakes, but some of their calls did not finish, so they have no fair score.

The sentences were not written by a native speaker and were typed, not spoken. Repeat the test with real recordings from shop owners, because background noise and speech recognition mistakes make it harder.
