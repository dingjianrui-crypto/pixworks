The Pixworks AI platform is a place where user can generate image by AI models, it allow users to generate image based on the text prompt or existing images, alternative it also provide a interactive UI where users can specify which particular area need to be edited.

# Functional Requirements:
the platform is consist with 4 main parts:
1. the index page is the place where user can generate images based on the existing image or purely by text prompt, or users can fuse multiple images.
2. the editor page which allow the user to edit the image in a interactive mode, for instance: select the areas where the user want to update, to tag the point where need to be edited.
3. the tasks page where the users can find all creations.
4. the pricing page where users can subscribe to a particular plan.

# Non-Functional Requirements:
1. User can login with google account.
2. User can pay the subscription with stripe payment method.

# UI Requirements:

## Index Page
1. segemented control - The upload image component can only upload one image when "AI Image Generation" is selected, and image is in preview mode when it is uploaded, but allow user to upload a new one to replace it. Users can upload multiple images when "Multi Image Fusion" is selected, and each of them is showed as a image thumbnail.
2. Try these examples - these bottons are shortcuts, when one of them is clicked, the respective text prompts are pop into the prompt textbox with placeholds.
3. Recent Tasks - this area is the image slider(recent-carousel) when user is not login, it advances the images automatically, Left/right arrow navigation, Pagination dots indicating the current slide.

## Editor Page
1. User can drag and drop an image to the cavas for editing, alternatively use the open file icon from the left toolbar. the image scales to the canvas size automatially, users can use the zoom toolbar to scale in and out the image manually. Users can use the hand to move the image if the image size exceede the size of the canvas
2. for interactive edit, users can use the circle icon from the toolbar to activate the tag feature, which allow the users to put a colored tag to the cursor point with an auto increased number, the rectangle icon is used when the users want to select the area where need to be edited.
3. the brush icon allows users to draw freehand strokes directly over the image. Brush strokes use the selected annotation color and opacity, remain aligned to the source image while zooming or panning, and do not modify the original image.
4. the undo/redo icons allow the users to return last step or advance to the next step. Each complete brush stroke is one undoable action.
5. the generate button sends an annotated derivative image along with the text prompt to the backend API for image generation. Fuse the visible brush strokes into the derivative and include the tags and rectangles as precise annotation data before sending the request. Do not modify the canonical source image.
6. the recent tasks show the latest 10 images in decendent order.

## Tasks Page
1. this page show all the generated images in decendent order, load 20 images by default without filter.
2. users can use the model name to filter the data. Show 20 images per page with explicit pagination controls; do not use infinite scrolling.

## Pricing Page
1. on the pricing page, users can subscribe a particular plan, the enterprise plan cannot be subscribed, it only shows the contact information.
2. 1 dollar is 1000 credits, 50 dollar is 50000 credits with 500 credits benefit.
3. the payment method is stripe.
4. generation credit prices are calculated from the BytePlus provider-cost baseline with configurable profit and discount rates.
5. the exact credits are charged before generation starts. A failed task receives a full refund of the amount charged for that task.

# API Reference

Image Generation & Edit API : https://console.byteplus.com/ark/region:ap-southeast-1/docs/ModelArk/1541523
Pixworks AI 4.0 is mapped to seedream-5-0-lite, Pixworks AI 4.0 Pro is mapped to seedream-5-0-pro

# Technical Requirements:

Frontend + Backend API     → Next.js
Hosting                    → Vercel
Database                   → PostgreSQL (Supabase)
ORM                        → Drizzle or Prisma
Auth                       → Google Login
Async generation workflow  → Vercel Workflow
Object storage             → Vercel Blob
Model input image access   → Keep the canonical upload private, create a temporary public Vercel Blob copy for model access, and delete the public copy after the task reaches a terminal state
UI                         → Tailwind CSS + shadcn/ui
