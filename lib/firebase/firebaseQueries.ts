// firebaseQueries.js
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc, where } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/firebaseConfig";
import { CartItem, Category, Product } from "@/types";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

const serializeFirestoreData = <T>(data: T): T =>
  JSON.parse(
    JSON.stringify(data, (_key, value: unknown) => {
      if (
        value &&
        typeof value === "object" &&
        "seconds" in value &&
        typeof value.seconds === "number" &&
        "nanoseconds" in value &&
        typeof value.nanoseconds === "number"
      ) {
        return new Date(value.seconds * 1000).toISOString();
      }

      return value;
    })
  ) as T;

export const fetchProducts = async () => {
  const querySnapshot = await getDocs(collection(db, "products"));
  return querySnapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
};

// Fetch Home Carousel Data
export const fetchHomeCarousel = async () => {
  const snapshot = await getDocs(collection(db, "homeCarousel"));
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
};

// lib/firebase/firebaseQueries.ts
// Add this function for logout
export function logoutUser(): void {
  // Clear localStorage
  localStorage.removeItem('siyana-user-name');
  localStorage.removeItem('siyana-user-mobile');
  localStorage.removeItem('siyana-user-token');
  localStorage.removeItem('siyana-cart'); // Optional: clear cart on logout
  localStorage.removeItem('siyana-cart-count'); // Optional: clear cart count
  
  // You might also want to sign out from Firebase auth if you're using it
  // import { auth } from "./firebaseConfig";
  // await signOut(auth);
}

// Fetch Gold Rate for Today
export const fetchTodaysGoldRate = async (todayDate: string) => {
  const goldQuery = query(
    collection(db, "goldRates"),
    where("date", "==", todayDate),
    limit(1)
  );

  const goldSnapshot = await getDocs(goldQuery);

  if (goldSnapshot.empty) return null;

  const docData = goldSnapshot.docs[0].data();
  return {
    perGram: docData.perGram,
    perPavan: docData.perPavan,
    date: docData.date,
    id: goldSnapshot.docs[0].id,
  };
};

// Combined Fetch if Needed
export const fetchHomePageData = async (todayDate: string) => {
  const [carouselData, goldRate] = await Promise.all([
    fetchHomeCarousel(),
    fetchTodaysGoldRate(todayDate),
  ]);

  return { carouselData, goldRate };
};

export const fetchCarouselItems = async () => {
  console.log("🔥 Fetching carousel data (no cache)...");

  try {
    const snapshot = await getDocs(collection(db, "homeCarousel"));
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  } catch (error) {
    console.error("❌ Firebase error:", error);
    throw error;
  }
};

export const fetchCategories = async (): Promise<Category[]> => {
  try {
    const snapshot = await getDocs(collection(db, "categories"));

    if (snapshot.empty) {
      console.warn("⚠️ No categories found");
      return []; // Safe empty return
    }

    const data = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Category[];

    return serializeFirestoreData(data.reverse());
  } catch (error: unknown) {
    console.error("❌ Category Fetch Error:", error);

    // throw readable error for UI
    throw new Error(
      error instanceof Error ? error.message : "Failed to fetch categories"
    );
  }
};


export const fetchProductsByCategory = async (categoryId: string): Promise<Product[]> => {
  try {
    const productsRef = collection(db, "products");
    const [directSnap, nestedSnap] = await Promise.all([
      getDocs(query(productsRef, where("category_id", "==", categoryId))),
      getDocs(query(productsRef, where("category.id", "==", categoryId))),
    ]);

    const productsById = new Map(
      directSnap.docs.map((productDoc) => [
        productDoc.id,
        { id: productDoc.id, ...productDoc.data() },
      ])
    );

    for (const productDoc of nestedSnap.docs) {
      if (!productsById.has(productDoc.id)) {
        productsById.set(productDoc.id, {
          id: productDoc.id,
          ...productDoc.data(),
        });
      }
    }

    return serializeFirestoreData(
      Array.from(productsById.values()) as Product[]
    );
  } catch (error) {
    console.error("❌ Product Fetch Error:", error);
    throw new Error("Failed to fetch products");
  }
};


export const fetchProductById = async (productId: string): Promise<Product | null> => {
  try {
    const productRef = doc(db, "products", productId);
    const productSnap = await getDoc(productRef);

    if (!productSnap.exists()) {
      return null;
    }

    const data = productSnap.data();

    // 👉 Serialize Firestore timestamps (to prevent Next.js client error)
    return {
      id: productSnap.id,
      ...data,
      createdAt: data.createdAt?.toDate?.().toISOString() || null,
      updatedAt: data.updatedAt?.toDate?.().toISOString() || null,
    } as Product;
  } catch (error) {
    console.error("❌ Product Fetch Error:", error);
    throw new Error("Failed to fetch product");
  }
};


export const fetchOffers = async () => {
  console.log("🔥 Fetching offers data...");

  try {
    const snapshot = await getDocs(collection(db, "offer"));
    console.log("📌 Docs fetched count:", snapshot.size);

    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  } catch (error) {
    console.error("❌ Firebase Fetch Error (offers):", error);
    throw error; // so React Query or your caller can handle it
  }
};


export const fetchGoldRate = async () => {
  try {
    const q = query(
      collection(db, "goldRates"),
      orderBy("createdAt", "desc"),
      limit(1)
    );

    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      console.log("⚠️ No gold rate found for today");
      return null;
    }

    const docData = snapshot.docs[0].data();
    return { id: snapshot.docs[0].id, ...docData };
  } catch (error) {
    console.error("❌ Firebase Fetch Error (gold rate):", error);
    throw error;
  }
};



const normalizeMobileNumber = (mobile: string): string => {
  const digits = mobile.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
};

const getMobileLookupValues = (mobile: string): string[] => {
  const digits = mobile.replace(/\D/g, "");
  const normalized = normalizeMobileNumber(mobile);
  const values = [mobile.trim(), digits, `+${digits}`, normalized, `+${normalized}`];

  if (normalized.length === 10) {
    values.push(`91${normalized}`, `+91${normalized}`, `0${normalized}`);
  }

  return [...new Set(values.filter(Boolean))];
};

const getMobileAuthEmail = (mobile: string): string =>
  `${normalizeMobileNumber(mobile)}@users.siyana.local`;

export const signupUser = async (name: string, mobile: string, password: string) => {
  try {
    const normalizedMobile = normalizeMobileNumber(mobile);
    if (normalizedMobile.length < 10 || normalizedMobile.length > 15) {
      throw new Error("Enter a valid mobile number.");
    }

    const existingUsers = await getDocs(
      query(
        collection(db, "users"),
        where("mobile", "in", getMobileLookupValues(mobile))
      )
    );
    if (!existingUsers.empty) {
      throw new Error("An account with this mobile number already exists.");
    }

    const email = getMobileAuthEmail(normalizedMobile);

    // 1. Create user in Firebase Auth
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    // 2. Update display name
    await updateProfile(user, { displayName: name });

    // 3. Create user document in Firestore with role 'customer'
    await setDoc(doc(db, "users", user.uid), {
      name,
      email,
      mobile: normalizedMobile,
      role: "customer",
      createdAt: new Date(),
    });

    return user; // return firebase auth user
  } catch (error) {
    console.error("Signup Error:", error);
    throw error;
  }
};

// Login
export const loginUser = async (identifier: string, password: string) => {
  try {
    const normalizedMobile = normalizeMobileNumber(identifier);
    if (normalizedMobile.length < 10 || normalizedMobile.length > 15) {
      throw new Error("Enter a valid mobile number.");
    }

    const snap = await getDocs(
      query(
        collection(db, "users"),
        where("mobile", "in", getMobileLookupValues(identifier))
      )
    );
    const userDoc = snap.docs.find((document) => {
      const data = document.data();
      return (
        data.role === "customer" &&
        typeof data.mobile === "string" &&
        normalizeMobileNumber(data.mobile) === normalizedMobile
      );
    });

    if (!userDoc) {
      throw new Error("No account found with this mobile number.");
    }

    const userData = userDoc.data();
    const emailToUse =
      typeof userData.email === "string" && userData.email
        ? userData.email
        : getMobileAuthEmail(normalizedMobile);

    // Sign in with email & password
    const userCredential = await signInWithEmailAndPassword(auth, emailToUse, password);
    const user = userCredential.user;

    // Fetch Firestore user document
    if (userData.role !== "customer") throw new Error("Access denied. Not a customer.");

    const token = await user.getIdToken();

    return {
      token,
      user: {
        uid: user.uid,
        ...userData,
        name: typeof userData.name === "string" ? userData.name : "",
        mobile: normalizedMobile,
      },
    };
  } catch (error: unknown) {
    console.error("Login Error:", error);
    throw error;
  }
};
export const addToCart = async (
  uid: string,
  product: Product,
  quantity = 1
) => {
  const cartRef = doc(db, "users", uid, "cart", String(product.id));
  const cartSnap = await getDoc(cartRef);

  if (cartSnap.exists()) {
    // Update quantity if product exists
    const currentQty = cartSnap.data().quantity || 0;
    await updateDoc(cartRef, { quantity: currentQty + quantity });
  } else {
    // Add new product
    await setDoc(cartRef, {
      ...serializeFirestoreData(product),
      quantity,
      addedAt: new Date(),
    });
  }
};



export const getUserCart = async (id: string): Promise<CartItem[]> => {
  console.log('hello ', id)
  if (!id) return [];

  const cartCollectionRef = collection(db, "users", id, "cart");

  try {
    const snapshot = await getDocs(cartCollectionRef);
    const cartItems: CartItem[] = [];

    snapshot.forEach((docItem) => {
      cartItems.push({ id: docItem.id, ...docItem.data() } as CartItem);
    });

    // Save count only in browser
    if (typeof window !== "undefined") {
      localStorage.setItem("siyana-cart-count", String(cartItems.length));
    }

    return cartItems;
  } catch (error) {
    console.error("Error fetching cart:", error);
    return [];
  }
};

export const removeFromCart = async (uid: string, productId: string | number) => {
  await deleteDoc(doc(db, "users", uid, "cart", productId + ""));
};

export const updateCartQuantity = async (
  uid: string,
  productId: string | number,
  newQuantity: number
) => {
  if (newQuantity < 1) return;
  const itemRef = doc(db, "users", uid, "cart", productId + "");
  await updateDoc(itemRef, { quantity: newQuantity });
};
export const clearCart = async (uid: string) => {
  const snapshot = await getDocs(collection(db, "users", uid, "cart"));
  const deleteOps = snapshot.docs.map((d) => deleteDoc(d.ref));
  await Promise.all(deleteOps);
};


export const addToWishlist = async (userId: string, product: Product) => {
  try {
    const wishlistRef = doc(
      collection(db, "users", userId, "wishlist"),
      String(product.id)
    );
    await setDoc(wishlistRef, {
      ...product,
      addedAt: new Date(),
    });
    return true;
  } catch (error) {
    console.error("Error adding to wishlist:", error);
    return false;
  }
};

// Create order for WhatsApp checkout
export const createOrder = async (
  userId: string,
  userEmail: string,
  userName: string,
  cartItems: CartItem[]
) => {
  try {
    // Generate order ID
    const orderId = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

    // Calculate total
    const totalAmount = cartItems.reduce(
      (sum, item) => sum + (item.price * item.quantity),
      0
    );

    // Create order document
    const orderData = {
      orderId,
      userId,
      userEmail,
      userName,
      items: cartItems,
      totalAmount,
      status: 'whatsapp_sent',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Save to Firestore
    await setDoc(doc(db, "orders", orderId), orderData);

    return { success: true, orderId, totalAmount };
  } catch (error) {
    console.error("Error creating order:", error);
    throw new Error("Failed to create order");
  }
};

// Get order by ID
export const getOrderById = async (orderId: string) => {
  try {
    const orderDoc = await getDoc(doc(db, "orders", orderId));
    if (!orderDoc.exists()) {
      return null;
    }
    return { id: orderDoc.id, ...orderDoc.data() };
  } catch (error) {
    console.error("Error fetching order:", error);
    return null;
  }
};
