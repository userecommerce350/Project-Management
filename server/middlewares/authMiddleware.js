export const protect = async (req, res, next) => {
    try {
        const auth = req.auth?.bind(req);
        const authData = auth ? await auth() : null;
        const userId = authData?.userId || req.clerkUser?.id || req.headers['x-clerk-user-id'];

        if (!userId) {
            if (process.env.NODE_ENV !== 'production') {
                req.authUser = { userId: 'local-dev-user' };
                return next();
            }

            return res.status(401).json({ message: "Unauthorized" });
        }

        req.authUser = { userId };
        return next();
    } catch (error) {
        console.log(error);
        return res.status(500).json({ message: error.code || error.message });
    }
};