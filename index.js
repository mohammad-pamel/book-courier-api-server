const express = require('express')
const cors = require('cors');
const app = express()
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const stripe = require('stripe')(process.env.STRIPE_SECRET);


const port = process.env.PORT || 5000;

const admin = require("firebase-admin");

// index.js
const decoded = Buffer.from(process.env.FIREBASE_SERVICE_KEY, "base64").toString("utf8");
const serviceAccount = JSON.parse(decoded);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});


//middleware
app.use(express.json());
app.use(cors());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.zyhkinn.mongodb.net/?appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();

    const db = client.db('book_courier_db');
    const booksCollection = db.collection('books');
    const usersCollection = db.collection('users');
    const ordersCollection = db.collection('orders');

    // users api
    app.get('/users', async (req, res) => {
      const cursor = usersCollection.find();
      const result = await cursor.toArray();
      res.send(result);
    })

    app.get('/users/:email/role', async (req, res) => {
      const email = req.params.email;
      const query = { email }
      const user = await usersCollection.findOne(query);
      res.send({ role: user?.role || 'user' })
    })

    app.get('/users/:id', async (req, res) => {
      const id = req.params.id;
      const result = await usersCollection.findOne({ _id: new ObjectId(id) });
      res.send(result);
    })


    app.post('/users', async (req, res) => {
      const user = req.body;
      user.role = 'user';
      user.createdAt = new Date();
      const email = user.email;
      const userExists = await usersCollection.findOne({ email });

      if (userExists) {
        return res.send({ message: 'user exists' });
      }

      const result = await usersCollection.insertOne(user);
      res.send(result);
    })

    app.patch('/users/:email', async (req, res) => {
      const email = req.params.email;
      const updatedInfo = req.body;

      const query = { email };
      const updateDoc = {
        $set: updatedInfo
      };

      const result = await usersCollection.updateOne(query, updateDoc);
      res.send(result);
    });


    app.patch('/users/:id', async (req, res) => {
      const id = req.params.id;
      const roleInfo = req.body;
      const query = { _id: new ObjectId(id) }

      const updatedDoc = {
        $set: {
          role: roleInfo.role
        }
      };

      const result = await usersCollection.updateOne(query, updatedDoc);
      res.send(result);
    });


    //books api
    app.get('/books', async (req, res) => {
      // const query = {}
      // const {} = req.query;
      const cursor = booksCollection.find().sort({ createdAt: -1 });
      const result = await cursor.toArray();
      res.send(result);
    })

     app.get('/latest-books', async (req, res) => {
            const cursor = booksCollection.find().sort({ createdAt: -1 }).limit(6);
            const result = await cursor.toArray();
            res.send(result);
        })

    app.post('/books', async (req, res) => {
      const book = req.body;
      const result = await booksCollection.insertOne(book);
      res.send(result)
    })

    app.get('/books/:id', async (req, res) => {
      const id = req.params.id;
      const result = await booksCollection.findOne({ _id: new ObjectId(id) });
      res.send(result);
    })


    app.patch('/books/:id', async (req, res) => {
      const id = req.params.id;
      const updatedBook = req.body;

      const filter = { _id: new ObjectId(id) };
      const updateDoc = {
        $set: updatedBook
      };

      const result = await booksCollection.updateOne(filter, updateDoc);
      res.send(result);
    });

    // orders api
    app.get('/orders', async (req, res) => {
      // const query = {}
      // const {} = req.query;
      const cursor = ordersCollection.find();
      const result = await cursor.toArray();
      res.send(result);
    })

    app.get('/orders/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) }
      const result = await ordersCollection.findOne(query);
      res.send(result);
    })

    app.post('/orders', async (req, res) => {
      const book = req.body;
      const result = await ordersCollection.insertOne(book);
      res.send(result);
    })

    app.patch('/orders/:id', async (req, res) => {
      const id = req.params.id;
      const updatedOrder = req.body;

      const filter = { _id: new ObjectId(id) };
      const updateDoc = {
        $set: updatedOrder
      };

      const result = await ordersCollection.updateOne(filter, updateDoc);
      res.send(result);
    });

    // Payment related apis

    app.post('/create-checkout-session', async (req, res) => {
      const paymentInfo = req.body;
      const amount = parseInt(paymentInfo.price) * 100;

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'usd',
              unit_amount: amount,
              product_data: {
                name: paymentInfo.bookName,
              },
            },
            quantity: 1,
          },
        ],
        customer_email: paymentInfo.customerEmail,
        mode: 'payment',
        metadata: {
          orderId: paymentInfo.orderId,
          bookName: paymentInfo.bookName,
        },
        success_url: `${process.env.SITE_DOMAIN}/dashboard/payment-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.SITE_DOMAIN}/dashboard/payment-cancelled`,
      });

      res.send({ url: session.url });
    });


    app.patch('/payment-success', async (req, res) => {
      const sessionId = req.query.session_id;
      const session = await stripe.checkout.sessions.retrieve(sessionId);

      if (session.payment_status === 'paid') {
        const id = session.metadata.orderId;
        const query = { _id: new ObjectId(id) }
        const update = {
          $set: {
            paymentStatus: 'paid',
            paymentDate: new Date()
            // deliveryStatus: 'pending-pickup'
          }
        }

        const result = await ordersCollection.updateOne(query, update);
        res.send(result);
      }
      // return res.send({ success: false })
    })




    // app.get('/books/:id', async (req, res) => {
    //     const id = req.params.id;
    //     const result = await booksCollection.findOne({_id: new ObjectId(id)});
    //     res.send(result);
    // })


    //     app.patch('/books/:id', async (req, res) => {
    //     const id = req.params.id;
    //     const updatedBook = req.body; 

    //     const filter = { _id: new ObjectId(id) };
    //     const updateDoc = {
    //         $set: updatedBook      
    //     };

    //     const result = await booksCollection.updateOne(filter, updateDoc);
    //     res.send(result);
    // });

    // app.patch('/books/:id', async (req, res) => {
    //     const id = req.params.id;
    //     const updatedBook = req.body;
    //     const filter = {_id: new ObjectId(id)};
    //     const updateDoc = {
    //         $set: updatedBook
    //     };
    //     const result = await booksCollection.updateOne(filter, updateDoc);
    //     res.send(result);
    // })



    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    // console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);


app.get('/', (req, res) => {
  res.send('Book Courierrrrrrr!')
})

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})
